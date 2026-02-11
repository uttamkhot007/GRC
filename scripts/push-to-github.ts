import { Octokit } from '@octokit/rest';
import * as fs from 'fs';
import * as path from 'path';

let connectionSettings: any;

async function getAccessToken() {
  if (connectionSettings && connectionSettings.settings.expires_at && new Date(connectionSettings.settings.expires_at).getTime() > Date.now()) {
    return connectionSettings.settings.access_token;
  }
  
  const hostname = process.env.REPLIT_CONNECTORS_HOSTNAME;
  const xReplitToken = process.env.REPL_IDENTITY 
    ? 'repl ' + process.env.REPL_IDENTITY 
    : process.env.WEB_REPL_RENEWAL 
    ? 'depl ' + process.env.WEB_REPL_RENEWAL 
    : null;

  if (!xReplitToken) {
    throw new Error('X_REPLIT_TOKEN not found');
  }

  connectionSettings = await fetch(
    'https://' + hostname + '/api/v2/connection?include_secrets=true&connector_names=github',
    {
      headers: {
        'Accept': 'application/json',
        'X_REPLIT_TOKEN': xReplitToken
      }
    }
  ).then(res => res.json()).then(data => data.items?.[0]);

  const accessToken = connectionSettings?.settings?.access_token || connectionSettings.settings?.oauth?.credentials?.access_token;

  if (!connectionSettings || !accessToken) {
    throw new Error('GitHub not connected');
  }
  return accessToken;
}

const REPO = 'GRC';
let OWNER = '';

function sleep(ms: number) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function getAllFiles(dir: string, baseDir: string = dir): Promise<{ path: string; content: string }[]> {
  const files: { path: string; content: string }[] = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  
  const ignoreDirs = ['node_modules', '.git', 'dist', '.cache', '.config', '.upm', 'attached_assets', 'uploads', '.local', 'replit_integrations'];
  const ignoreFiles = ['.replit', 'replit.nix', '.gitignore', 'package-lock.json'];
  
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    const relativePath = path.relative(baseDir, fullPath);
    
    if (entry.isDirectory()) {
      if (!ignoreDirs.includes(entry.name) && !entry.name.startsWith('.')) {
        files.push(...await getAllFiles(fullPath, baseDir));
      }
    } else {
      if (!ignoreFiles.includes(entry.name) && !entry.name.endsWith('.log')) {
        try {
          const stat = fs.statSync(fullPath);
          if (stat.size > 1024 * 1024) {
            console.log('Skipping large file:', relativePath, `(${(stat.size / 1024).toFixed(0)}KB)`);
            continue;
          }
          const content = fs.readFileSync(fullPath, 'utf-8');
          files.push({ path: relativePath, content });
        } catch (e) {
          console.log('Skipping binary/unreadable file:', relativePath);
        }
      }
    }
  }
  
  return files;
}

async function createBlobWithRetry(octokit: Octokit, file: { path: string; content: string }, attempt = 1): Promise<string | null> {
  try {
    const { data: blob } = await octokit.git.createBlob({
      owner: OWNER,
      repo: REPO,
      content: Buffer.from(file.content).toString('base64'),
      encoding: 'base64'
    });
    return blob.sha;
  } catch (e: any) {
    if (e.status === 403 && attempt <= 5) {
      const wait = Math.pow(2, attempt) * 1000;
      console.log(`  Rate limited on ${file.path}, waiting ${wait/1000}s (attempt ${attempt}/5)...`);
      await sleep(wait);
      return createBlobWithRetry(octokit, file, attempt + 1);
    }
    console.log(`Error creating blob for ${file.path}: ${e.message}`);
    return null;
  }
}

async function main() {
  try {
    const accessToken = await getAccessToken();
    const octokit = new Octokit({ auth: accessToken });
    
    const { data: user } = await octokit.users.getAuthenticated();
    OWNER = user.login;
    console.log('Authenticated as:', OWNER);
    
    try {
      await octokit.repos.get({ owner: OWNER, repo: REPO });
      console.log('Repository exists:', `${OWNER}/${REPO}`);
    } catch (e: any) {
      if (e.status === 404) {
        console.log('Creating repository:', REPO);
        await octokit.repos.createForAuthenticatedUser({
          name: REPO,
          description: 'GRC Shield - Enterprise Governance, Risk & Compliance Platform',
          private: false,
          auto_init: true
        });
        await sleep(3000);
      } else {
        throw e;
      }
    }
    
    let sha: string | undefined;
    try {
      const { data: ref } = await octokit.git.getRef({
        owner: OWNER,
        repo: REPO,
        ref: 'heads/main'
      });
      sha = ref.object.sha;
      console.log('Current HEAD:', sha);
    } catch (e) {
      console.log('No main branch yet');
    }
    
    console.log('Collecting files...');
    const files = await getAllFiles('/home/runner/workspace');
    console.log(`Found ${files.length} files to upload`);
    
    const blobs: { path: string; sha: string }[] = [];
    const BATCH_SIZE = 10;
    
    for (let i = 0; i < files.length; i += BATCH_SIZE) {
      const batch = files.slice(i, i + BATCH_SIZE);
      console.log(`Processing batch ${Math.floor(i/BATCH_SIZE)+1}/${Math.ceil(files.length/BATCH_SIZE)} (files ${i+1}-${Math.min(i+BATCH_SIZE, files.length)})`);
      
      const results = await Promise.all(
        batch.map(file => createBlobWithRetry(octokit, file))
      );
      
      for (let j = 0; j < batch.length; j++) {
        if (results[j]) {
          blobs.push({ path: batch[j].path, sha: results[j]! });
        }
      }
      
      if (i + BATCH_SIZE < files.length) {
        await sleep(500);
      }
    }
    
    console.log(`Created ${blobs.length}/${files.length} blobs, creating tree...`);
    
    const { data: tree } = await octokit.git.createTree({
      owner: OWNER,
      repo: REPO,
      tree: blobs.map(b => ({
        path: b.path,
        mode: '100644' as const,
        type: 'blob' as const,
        sha: b.sha
      }))
    });
    
    console.log('Creating commit...');
    const { data: commit } = await octokit.git.createCommit({
      owner: OWNER,
      repo: REPO,
      message: 'GRC Shield - Open Source Production Release\n\nOpen-source migration complete:\n- Standalone auth (bcrypt + MFA)\n- Local file storage (multer)\n- Docker deployment ready\n- No platform dependencies',
      tree: tree.sha,
      parents: sha ? [sha] : []
    });
    
    console.log('Updating main branch...');
    try {
      await octokit.git.updateRef({
        owner: OWNER,
        repo: REPO,
        ref: 'heads/main',
        sha: commit.sha,
        force: true
      });
    } catch (e) {
      await octokit.git.createRef({
        owner: OWNER,
        repo: REPO,
        ref: 'refs/heads/main',
        sha: commit.sha
      });
    }
    
    console.log('\nSuccessfully pushed to GitHub!');
    console.log(`Repository: https://github.com/${OWNER}/${REPO}`);
    
  } catch (error: any) {
    console.error('Error:', error.message);
    if (error.response) {
      console.error('Response:', JSON.stringify(error.response.data, null, 2));
    }
  }
}

main();
