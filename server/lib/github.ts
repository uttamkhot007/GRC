import { Octokit } from '@octokit/rest'

export async function getUncachableGitHubClient() {
  const accessToken = process.env.GITHUB_TOKEN;
  
  if (!accessToken) {
    throw new Error('GITHUB_TOKEN environment variable not set. Configure it with a GitHub Personal Access Token.');
  }
  
  return new Octokit({ auth: accessToken });
}
