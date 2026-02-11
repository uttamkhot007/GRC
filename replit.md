# GRC Shield - Enterprise Governance, Risk & Compliance Platform

## Overview
GRC Shield is an open-source, AI-enabled multi-tenant platform designed to streamline Governance, Risk, and Compliance (GRC) processes for enterprises. It offers predictive compliance insights, robust risk management, and a premium 3D glassmorphism user interface. The platform's modular architecture supports policy management, risk assessments, compliance tracking, data privacy, auditing, and vendor risk management. The project aims to deliver an intuitive, powerful, and visually engaging GRC solution leveraging cutting-edge technology to meet complex regulatory and operational demands across diverse regions and industries.

## User Preferences
I prefer that the agent adheres to the existing architectural patterns and technology choices. When suggesting changes or implementing new features, prioritize solutions that maintain the current premium UI/UX design language. Focus on using real data from the PostgreSQL database rather than mock data for all functionalities. I value detailed explanations for any significant changes or complex logic introduced. Do not introduce new external dependencies without explicit approval.

## System Architecture

### UI/UX Decisions
The platform features a premium dark theme with a 3D glassmorphism design, incorporating mesh gradient backgrounds, 3D card effects, glossy buttons, gradient text, glow effects, and animated transitions. The frontend is built with React, TypeScript, Shadcn UI, and Tailwind CSS.

### Technical Implementations
The application utilizes a modern web stack:
- **Frontend**: React 18, TypeScript, TanStack Query, Wouter, Recharts, Shadcn UI, Tailwind CSS.
- **Backend**: Express.js with TypeScript.
- **Database**: PostgreSQL with Drizzle ORM.
- **Authentication**: Standalone session-based auth with bcrypt + TOTP MFA.
- **File Storage**: Local filesystem with multer (S3-compatible upgrade path).

### Feature Specifications
- **Multi-Portal Architecture**: Includes Super Admin, Tenant Admin, Auditor, and End User portals.
- **Tableau-Quality Dashboards**: Interactive charts and AI insights for GRC data visualization.
- **Core GRC Modules**: Governance (policy management, framework library), Risk Management, Compliance, Data Privacy, Auditing, and Vendor Management.
- **AI Intelligence**: OpenAI integration for various GRC functions including compliance gap detection, policy recommendations, and risk analysis.
- **Content Libraries**: Extensive libraries for policies, processes, procedures, frameworks, and controls, with many AI-enriched and cross-framework mappings.
- **Tenant-Framework Applicability**: Multi-dimensional system for assigning frameworks to tenants.
- **Tenant Management**: Super admin capabilities for managing tenants, roles, licenses, and security.
- **Report Center**: Provides 35 report templates across GRC categories.
- **Enterprise Features**: Trust Center, Continuous Control Monitoring, Evidence Management, Regulatory Intelligence, ESG Module, Integration Hub, and a comprehensive Business Continuity Management (BCM) Module with 12 components.
- **Approval Workflow System**: Configurable multi-level approval chains for GRC entities.
- **Custom Framework Creation**: Allows custom framework and control creation, including CSV import.
- **Employee Portal**: Features policy acknowledgment, training, device management, and an AI InfoSec Help assistant.
- **Security Module**: Includes Vulnerability Management, Security Findings tracking, Security Posture Assessment with AI, and DSPM (Data Security Posture Management).
- **Privacy Wizard**: AI-powered 6-step automation for privacy compliance setup, including framework selection, organization profiling, data inventory, legal basis configuration, DSR & Consent configuration, and gap analysis.
- **Integrated Security Scanning Engines**: Email Security Assessment, Web Application Scanner, Dark Web Monitor, and Threat Intelligence, unified under a Vulnerability Management view.
- **Vendor Risk Management Module**: Comprehensive vendor registry, risk assessments with various questionnaire templates, AI-powered analysis, contract management, and due diligence.
- **Enterprise GRC Competitive Features**: Includes Cyber Risk Quantification (FAIR methodology), Incident Management, Workflow Builder, Regulatory Change Management, SOX Compliance, Continuous Control Monitoring, AI Compliance Assistant, Data Lineage Tracking, Data Access Governance, GenAI Security Controls, Data Quality Monitoring, Issue & Exception Management, Control Testing Automation, and Compliance Score Benchmarking.

### System Design Choices
- **Multi-tenancy**: Isolated data for multiple independent tenants.
- **Role-Based Access Control (RBAC)**: Granular access based on user roles (super_admin, tenant_admin, auditor, end_user), supporting multi-tenant access.
- **Modular Structure**: Codebase organized into `client/`, `server/`, and `shared/`.
- **Database Schema**: Comprehensive PostgreSQL schema with Drizzle ORM.
- **API Design**: RESTful API endpoints.
- **Password Security**: All passwords hashed with bcrypt (12 rounds) with TOTP MFA support.
- **Scalability Architecture**: Designed for 100s of tenants and 1M+ users/devices, targeting 99.9% uptime. Includes database optimization (connection pooling, comprehensive indexing), multi-tier LRU caching, rate limiting (standard, auth, AI, search, upload, export endpoints), and pagination (offset-based and cursor-based).
- **Health Monitoring**: Liveness, readiness, and detailed health probes, with Prometheus-compatible metrics for database, cache, and memory.

## Production Readiness (February 2026)
- Removed all platform-specific dependencies for portability
- Standalone authentication system (bcrypt + MFA, no external auth provider required)
- Local file storage with multer (S3-compatible upgrade path)
- OpenAI API key configurable via standard OPENAI_API_KEY env var
- Docker and docker-compose ready for self-hosted deployment
- GitHub URL references replaced with dynamic window.location.origin

## External Dependencies

- **Database**: PostgreSQL 14+ (any provider: Neon, Supabase, AWS RDS, GCP Cloud SQL, local)
- **Frontend Frameworks/Libraries**: React, TypeScript, TanStack Query, Wouter, Recharts, Shadcn UI, Tailwind CSS
- **Backend Frameworks/Libraries**: Express.js, Drizzle ORM
- **Authentication**: Standalone (bcrypt + express-session + speakeasy TOTP MFA)
- **File Storage**: Local filesystem via multer (S3-compatible upgrade available)
- **AI Integration**: OpenAI (standard API key via OPENAI_API_KEY)
- **PDF/Word Export**: `jsPDF`, `docx`
- **Security Scanning (Simulated/Planned)**:
    - Web App Scanning: OWASP ZAP, Nuclei, Acunetix, Qualys WAS
    - Dark Web Monitoring: HIBP API, SpyCloud, Flare, Recorded Future
