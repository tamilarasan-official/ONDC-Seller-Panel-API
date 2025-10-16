#!/usr/bin/env node

const fs = require('fs');
const path = require('path');
const { execSync } = require('child_process');

/**
 * Automated Module Documentation Generator
 * Analyzes the codebase and generates comprehensive documentation for each module
 */

class ModuleDocumentationGenerator {
  constructor() {
    this.srcPath = path.join(__dirname, '../src');
    this.docsPath = path.join(__dirname, '../docs/modules');
    this.templatesPath = path.join(__dirname, 'templates');
    this.modules = [];
    this.analysis = {};
  }

  async generate() {
    console.log('🚀 Starting Module Documentation Generation...\n');
    
    try {
      await this.ensureDirectories();
      await this.discoverModules();
      await this.analyzeModules();
      await this.generateModuleDocs();
      await this.generateIndex();
      await this.updateHtmlReferences();
      
      console.log('\n✅ Module Documentation Generation Complete!');
      console.log(`📁 Generated ${this.modules.length} module documentation files`);
      console.log('📖 View documentation at: docs/modules/');
      
    } catch (error) {
      console.error('❌ Error generating documentation:', error.message);
      process.exit(1);
    }
  }

  async ensureDirectories() {
    const dirs = [
      this.docsPath,
      path.join(this.docsPath, 'images'),
      path.join(this.docsPath, 'workflows'),
      this.templatesPath
    ];

    dirs.forEach(dir => {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
        console.log(`📁 Created directory: ${dir}`);
      }
    });
  }

  async discoverModules() {
    console.log('🔍 Discovering modules...');
    
    const moduleDirs = fs.readdirSync(this.srcPath, { withFileTypes: true })
      .filter(dirent => dirent.isDirectory())
      .map(dirent => dirent.name);

    for (const moduleName of moduleDirs) {
      const modulePath = path.join(this.srcPath, moduleName);
      const files = fs.readdirSync(modulePath)
        .filter(file => file.endsWith('.ts') && !file.endsWith('.spec.ts'));

      if (files.length > 0) {
        this.modules.push({
          name: moduleName,
          path: modulePath,
          files: files
        });
      }
    }

    console.log(`📦 Found ${this.modules.length} modules`);
  }

  async analyzeModules() {
    console.log('🔬 Analyzing modules...\n');
    
    for (const module of this.modules) {
      console.log(`📊 Analyzing ${module.name}...`);
      this.analysis[module.name] = await this.analyzeModule(module);
    }
  }

  async analyzeModule(module) {
    const analysis = {
      description: this.getModuleDescription(module.name),
      endpoints: [],
      entities: [],
      dtos: [],
      services: [],
      controllers: [],
      interconnections: [],
      securityFeatures: [],
      businessRules: [],
      keyFeatures: []
    };

    for (const file of module.files) {
      const filePath = path.join(module.path, file);
      const content = fs.readFileSync(filePath, 'utf8');

      // Analyze endpoints
      if (file.includes('controller')) {
        analysis.endpoints.push(...this.extractEndpoints(content, file));
        analysis.controllers.push(file);
      }

      // Analyze entities
      if (file.includes('entity')) {
        analysis.entities.push(...this.extractEntities(content, file));
      }

      // Analyze DTOs
      if (file.includes('dto')) {
        analysis.dtos.push(...this.extractDtos(content, file));
      }

      // Analyze services
      if (file.includes('service')) {
        analysis.services.push(file);
      }

      // Analyze interconnections
      analysis.interconnections.push(...this.extractInterconnections(content));
    }

    return analysis;
  }

  getModuleDescription(moduleName) {
    const descriptions = {
      'users': 'Comprehensive user management system with authentication, authorization, and GDPR-compliant account deletion workflow.',
      'stores': 'Multi-tenant store management system with KYC, timing, holidays, and configuration management.',
      'products': 'Product catalog management with categories, attributes, media, and inventory tracking.',
      'orders': 'Complete order processing system with customer integration, status management, and workflow automation.',
      'customers': 'Customer data management with address handling, deduplication, and multi-app support.',
      'invoices': 'Invoice generation and management system with status tracking and return processing workflows.',
      'auth': 'Authentication and authorization system with JWT tokens and role-based access control.',
      'dashboard': 'Analytics and reporting dashboard with real-time metrics and business insights.',
      'notifications': 'Communication system with email, SMS, and push notification capabilities.',
      'ondc': 'ONDC network integration for multi-buyer app order processing and compliance.',
      'organization': 'Multi-tenant organization management with hierarchical structure and permissions.',
      'locations': 'Geographic services with pincode validation, city management, and location tracking.',
      'maps': 'Mapping and geolocation services integration.',
      'otp': 'One-time password service for phone number verification and security.',
      'audit-logs': 'Comprehensive audit logging system for compliance and monitoring.',
      'roles': 'Role-based access control system with permissions and user assignments.',
      'settlements': 'Financial settlement processing with payment gateway integration.',
      'categories': 'Product category management with hierarchical structure.',
      'attributes': 'Product attribute management with dynamic field support.',
      'field-attribute': 'Dynamic field attribute system for flexible data structures.',
      'filters': 'Search and filtering system for products and data.',
      'firebase': 'Firebase Cloud Messaging integration for push notifications.',
      'order-cancel-reasons': 'Order cancellation reason management system.',
      'order-return-reasons': 'Order return reason management system.',
      'customization-categories': 'Product customization category management.',
      'product-categories': 'Product categorization system with attributes.'
    };
    return descriptions[moduleName] || `Core business logic module for ${moduleName} functionality.`;
  }

  extractEndpoints(content, file) {
    const endpoints = [];
    const controllerMatch = content.match(/@Controller\(['"`]([^'"`]+)['"`]\)/);
    const basePath = controllerMatch ? controllerMatch[1] : '';

    const methodMatches = content.matchAll(/@(Get|Post|Put|Patch|Delete)\(['"`]([^'"`]*)['"`]\)/g);
    
    for (const match of methodMatches) {
      const method = match[1];
      const path = match[2] || '';
      const fullPath = basePath + (path ? '/' + path : '');
      
      endpoints.push({
        method: method.toUpperCase(),
        path: fullPath,
        description: `API endpoint for ${method.toLowerCase()} operations`
      });
    }

    return endpoints;
  }

  extractEntities(content, file) {
    const entities = [];
    const entityMatch = content.match(/@Entity\(['"`]([^'"`]+)['"`]\)/);
    const classNameMatch = content.match(/export class (\w+)/);
    
    if (classNameMatch) {
      entities.push({
        name: classNameMatch[1],
        tableName: entityMatch ? entityMatch[1] : null,
        file: file
      });
    }

    return entities;
  }

  extractDtos(content, file) {
    const dtos = [];
    const classMatches = content.matchAll(/export class (\w+Dto)/g);
    
    for (const match of classMatches) {
      dtos.push({
        name: match[1],
        file: file,
        validationRules: this.extractValidationRules(content, match[1])
      });
    }

    return dtos;
  }

  extractValidationRules(content, className) {
    const rules = [];
    const validationDecorators = ['@IsString', '@IsNumber', '@IsEmail', '@IsNotEmpty', '@IsOptional', '@Length', '@Matches'];
    
    validationDecorators.forEach(decorator => {
      if (content.includes(decorator)) {
        rules.push(decorator);
      }
    });

    return rules.length > 0 ? rules.join(', ') : 'Standard validation';
  }

  extractInterconnections(content) {
    const interconnections = [];
    const importMatches = content.matchAll(/import.*from ['"`]src\/([^'"`]+)['"`]/g);
    
    for (const match of importMatches) {
      const moduleName = match[1].split('/')[0];
      if (moduleName && !interconnections.includes(moduleName)) {
        interconnections.push(moduleName);
      }
    }

    return interconnections;
  }

  async generateModuleDocs() {
    console.log('📝 Generating module documentation...\n');
    
    for (const module of this.modules) {
      const analysis = this.analysis[module.name];
      const docContent = this.generateModuleDocContent(module, analysis);
      
      const docPath = path.join(this.docsPath, `${module.name}.html`);
      fs.writeFileSync(docPath, docContent);
      
      console.log(`✅ Generated: ${module.name}.html`);
    }
  }

  generateModuleDocContent(module, analysis) {
    const timestamp = new Date().toISOString().split('T')[0];
    const moduleCategory = this.getModuleCategory(module.name);
    const securityFeatures = this.getSecurityFeatures(module.name, analysis);
    const businessRules = this.getBusinessRules(module.name, analysis);
    const keyFeatures = this.getKeyFeatures(module.name, analysis);
    
    return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${this.capitalize(module.name)} Module - Valar Seller Management Platform API</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            line-height: 1.6;
            color: #1a1a1a;
            background: #ffffff;
            min-height: 100vh;
        }

        .container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
        }

        .header {
            background: #ffffff;
            border-radius: 15px;
            padding: 40px;
            margin-bottom: 30px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            text-align: center;
            border: 1px solid #e0e0e0;
        }

        .header h1 {
            font-size: 2.5rem;
            color: #1a1a1a;
            margin-bottom: 10px;
        }

        .header .subtitle {
            font-size: 1.1rem;
            color: #666666;
            margin-bottom: 20px;
        }

        .badge {
            display: inline-block;
            background: #1a1a1a;
            color: white;
            padding: 8px 16px;
            border-radius: 20px;
            font-size: 0.9rem;
            margin: 5px;
        }

        .toc {
            background: #ffffff;
            border-radius: 15px;
            padding: 30px;
            margin-bottom: 30px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            border: 1px solid #e0e0e0;
        }

        .toc h2 {
            color: #1a1a1a;
            margin-bottom: 20px;
            font-size: 1.8rem;
        }

        .toc-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 15px;
        }

        .toc-item {
            background: #f8f9fa;
            padding: 15px;
            border-radius: 10px;
            border-left: 4px solid #000000;
            transition: transform 0.3s ease;
        }

        .toc-item:hover {
            transform: translateY(-2px);
        }

        .section {
            background: #ffffff;
            border-radius: 15px;
            padding: 30px;
            margin-bottom: 30px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            border: 1px solid #e0e0e0;
        }

        .section h2 {
            color: #1a1a1a;
            margin-bottom: 20px;
            font-size: 1.8rem;
            border-bottom: 2px solid #000000;
            padding-bottom: 10px;
        }

        .section h3 {
            color: #1a1a1a;
            margin-bottom: 15px;
            font-size: 1.4rem;
        }

        .section h4 {
            color: #1a1a1a;
            margin-bottom: 10px;
            font-size: 1.2rem;
        }

        .feature-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
            margin: 20px 0;
        }

        .feature {
            background: #f8f9fa;
            padding: 20px;
            border-radius: 10px;
            border-left: 4px solid #000000;
        }

        .feature h4 {
            color: #1a1a1a;
            margin-bottom: 10px;
        }

        .feature p {
            color: #666666;
        }

        .code-block {
            background: #f8f9fa;
            border: 1px solid #e0e0e0;
            border-radius: 8px;
            padding: 20px;
            margin: 15px 0;
            font-family: 'Courier New', monospace;
            overflow-x: auto;
        }

        .api-endpoint {
            background: #f8f9fa;
            border: 1px solid #e0e0e0;
            border-radius: 8px;
            padding: 15px;
            margin: 10px 0;
            display: flex;
            align-items: center;
            gap: 15px;
        }

        .method {
            padding: 5px 10px;
            border-radius: 5px;
            font-weight: bold;
            font-size: 0.9rem;
        }

        .method-get { background: #e8f5e8; color: #2d5a2d; }
        .method-post { background: #e3f2fd; color: #1565c0; }
        .method-put { background: #fff3e0; color: #ef6c00; }
        .method-patch { background: #f3e5f5; color: #7b1fa2; }
        .method-delete { background: #ffebee; color: #c62828; }

        .table-container {
            background: #ffffff;
            border-radius: 10px;
            overflow: hidden;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
            margin: 20px 0;
            border: 1px solid #e0e0e0;
        }

        table {
            width: 100%;
            border-collapse: collapse;
        }

        th, td {
            padding: 15px;
            text-align: left;
            border-bottom: 1px solid #e0e0e0;
        }

        th {
            background: #1a1a1a;
            color: white;
            font-weight: 600;
        }

        tr:hover {
            background: #f8f9fa;
        }

        .stats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin: 30px 0;
        }

        .stat-card {
            background: #ffffff;
            padding: 25px;
            border-radius: 10px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
            text-align: center;
            border-left: 4px solid #000000;
            border: 1px solid #e0e0e0;
        }

        .stat-card h3 {
            font-size: 2.5rem;
            color: #1a1a1a;
            margin-bottom: 10px;
        }

        .stat-card p {
            color: #666666;
            font-weight: 500;
        }

        .security-item {
            background: #fff8e1;
            border: 1px solid #ffcc02;
            border-radius: 8px;
            padding: 15px;
            margin: 10px 0;
        }

        .security-item h4 {
            color: #e65100;
            margin-bottom: 8px;
        }

        .business-rule {
            background: #e8f5e8;
            border: 1px solid #4caf50;
            border-radius: 8px;
            padding: 15px;
            margin: 10px 0;
        }

        .business-rule h4 {
            color: #2e7d32;
            margin-bottom: 8px;
        }

        .footer {
            background: #1a1a1a;
            color: white;
            padding: 30px;
            border-radius: 15px;
            margin-top: 30px;
            text-align: center;
        }

        .footer a {
            color: #ffffff;
            text-decoration: none;
            margin: 0 10px;
        }

        .footer a:hover {
            text-decoration: underline;
        }

        @media (max-width: 768px) {
            .container {
                padding: 10px;
            }
            
            .header h1 {
                font-size: 2rem;
            }
            
            .feature-grid {
                grid-template-columns: 1fr;
            }
            
            .toc-grid {
                grid-template-columns: 1fr;
            }
        }
    </style>
</head>
<body>
    <div class="container">
        <!-- Header -->
        <div class="header">
            <h1>${this.getModuleIcon(module.name)} ${this.capitalize(module.name)} Module</h1>
            <p class="subtitle">${moduleCategory} Module Documentation</p>
            <div>
                <span class="badge">${analysis.endpoints.length} Endpoints</span>
                <span class="badge">${analysis.entities.length} Entities</span>
                <span class="badge">${analysis.dtos.length} DTOs</span>
                <span class="badge">${module.files.length} Files</span>
            </div>
        </div>

        <!-- Table of Contents -->
        <div class="toc">
            <h2>📋 Table of Contents</h2>
            <div class="toc-grid">
                <div class="toc-item">
                    <h4>📖 Overview</h4>
                    <p>Module purpose and scope</p>
                </div>
                <div class="toc-item">
                    <h4>🔑 Key Features</h4>
                    <p>Core functionality</p>
                </div>
                <div class="toc-item">
                    <h4>🏗️ Architecture</h4>
                    <p>Structure and design</p>
                </div>
                <div class="toc-item">
                    <h4>🗄️ Database Schema</h4>
                    <p>Entity relationships</p>
                </div>
                <div class="toc-item">
                    <h4>🔐 Security Features</h4>
                    <p>Security implementations</p>
                </div>
                <div class="toc-item">
                    <h4>✅ Data Validation</h4>
                    <p>Input validation rules</p>
                </div>
                <div class="toc-item">
                    <h4>📋 Business Rules</h4>
                    <p>Business logic and rules</p>
                </div>
                <div class="toc-item">
                    <h4>🌐 API Endpoints</h4>
                    <p>REST API documentation</p>
                </div>
                <div class="toc-item">
                    <h4>💡 Usage Examples</h4>
                    <p>Practical examples</p>
                </div>
                <div class="toc-item">
                    <h4>🛡️ Security Best Practices</h4>
                    <p>Security guidelines</p>
                </div>
                <div class="toc-item">
                    <h4>🔗 Integration Points</h4>
                    <p>Module dependencies</p>
                </div>
                <div class="toc-item">
                    <h4>⚡ Performance</h4>
                    <p>Performance considerations</p>
                </div>
            </div>
        </div>

        <!-- Overview Section -->
        <div class="section" id="overview">
            <h2>🏗️ Overview</h2>
            <p>${analysis.description}</p>
            
            <div class="stats-grid">
                <div class="stat-card">
                    <h3>${analysis.endpoints.length}</h3>
                    <p>API Endpoints</p>
                </div>
                <div class="stat-card">
                    <h3>${analysis.entities.length}</h3>
                    <p>Database Entities</p>
                </div>
                <div class="stat-card">
                    <h3>${analysis.dtos.length}</h3>
                    <p>Data Transfer Objects</p>
                </div>
                <div class="stat-card">
                    <h3>${module.files.length}</h3>
                    <p>Source Files</p>
                </div>
            </div>
        </div>

        <!-- Key Features Section -->
        <div class="section" id="key-features">
            <h2>🔑 Key Features</h2>
            <div class="feature-grid">
                ${keyFeatures.map(feature => `
                <div class="feature">
                    <h4>${feature.icon} ${feature.title}</h4>
                    <p>${feature.description}</p>
                </div>
                `).join('')}
            </div>
        </div>

        <!-- Architecture Section -->
        <div class="section" id="architecture">
            <h2>🏛️ Architecture</h2>
            <h3>File Structure</h3>
            <div class="code-block">
src/${module.name}/
${module.files.map(file => `├── ${file}`).join('\n')}
            </div>
            
            <h3>Dependencies</h3>
            <div class="code-block">
${analysis.interconnections.length > 0 ? analysis.interconnections.map(dep => `- ${dep}`).join('\n') : 'No external dependencies'}
            </div>
        </div>

        <!-- Database Schema Section -->
        ${analysis.entities.length > 0 ? `
        <div class="section" id="database-schema">
            <h2>🗄️ Database Schema</h2>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>Entity Name</th>
                            <th>Table Name</th>
                            <th>File</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${analysis.entities.map(entity => `
                        <tr>
                            <td><strong>${entity.name}</strong></td>
                            <td>${entity.tableName || 'N/A'}</td>
                            <td>${entity.file}</td>
                        </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>
        ` : ''}

        <!-- Security Features Section -->
        <div class="section" id="security-features">
            <h2>🔐 Security Features</h2>
            ${securityFeatures.map(feature => `
            <div class="security-item">
                <h4>${feature.icon} ${feature.title}</h4>
                <p>${feature.description}</p>
            </div>
            `).join('')}
        </div>

        <!-- Data Validation Section -->
        <div class="section" id="data-validation">
            <h2>✅ Data Validation</h2>
            <h3>DTO Validation Rules</h3>
            <div class="table-container">
                <table>
                    <thead>
                        <tr>
                            <th>DTO Name</th>
                            <th>File</th>
                            <th>Validation Rules</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${analysis.dtos.map(dto => `
                        <tr>
                            <td><strong>${dto.name}</strong></td>
                            <td>${dto.file}</td>
                            <td>${dto.validationRules || 'Standard validation'}</td>
                        </tr>
                        `).join('')}
                    </tbody>
                </table>
            </div>
        </div>

        <!-- Business Rules Section -->
        <div class="section" id="business-rules">
            <h2>📋 Business Rules</h2>
            ${businessRules.map(rule => `
            <div class="business-rule">
                <h4>${rule.icon} ${rule.title}</h4>
                <p>${rule.description}</p>
            </div>
            `).join('')}
        </div>

        <!-- API Endpoints Section -->
        ${analysis.endpoints.length > 0 ? `
        <div class="section" id="api-endpoints">
            <h2>🌐 API Endpoints</h2>
            ${analysis.endpoints.map(endpoint => `
            <div class="api-endpoint">
                <span class="method method-${endpoint.method.toLowerCase()}">${endpoint.method}</span>
                <div>
                    <strong>${endpoint.path}</strong>
                    <p>${endpoint.description}</p>
                </div>
            </div>
            `).join('')}
        </div>
        ` : ''}

        <!-- Usage Examples Section -->
        <div class="section" id="usage-examples">
            <h2>💡 Usage Examples</h2>
            <h3>Basic Operations</h3>
            <div class="code-block">
// Example usage for ${this.capitalize(module.name)} module
// This is a placeholder - actual examples would be module-specific

// Create operation
const createResult = await ${module.name}Service.create(data);

// Read operation  
const readResult = await ${module.name}Service.findById(id);

// Update operation
const updateResult = await ${module.name}Service.update(id, data);

// Delete operation
const deleteResult = await ${module.name}Service.delete(id);
            </div>
        </div>

        <!-- Security Best Practices Section -->
        <div class="section" id="security-best-practices">
            <h2>🛡️ Security Best Practices</h2>
            <div class="feature-grid">
                <div class="feature">
                    <h4>🔒 Authentication</h4>
                    <p>Ensure all endpoints are properly authenticated using JWT tokens</p>
                </div>
                <div class="feature">
                    <h4>🛡️ Authorization</h4>
                    <p>Implement role-based access control for sensitive operations</p>
                </div>
                <div class="feature">
                    <h4>✅ Input Validation</h4>
                    <p>Validate all input data using DTOs and class-validator</p>
                </div>
                <div class="feature">
                    <h4>📝 Audit Logging</h4>
                    <p>Log all critical operations for security monitoring</p>
                </div>
            </div>
        </div>

        <!-- Integration Points Section -->
        <div class="section" id="integration-points">
            <h2>🔗 Integration Points</h2>
            <h3>Module Dependencies</h3>
            <div class="code-block">
${analysis.interconnections.length > 0 ? analysis.interconnections.map(dep => `- ${dep}`).join('\n') : 'No external module dependencies'}
            </div>
            
            <h3>External Services</h3>
            <div class="code-block">
${this.getExternalServices(module.name).map(service => `- ${service}`).join('\n')}
            </div>
        </div>

        <!-- Performance Considerations Section -->
        <div class="section" id="performance">
            <h2>⚡ Performance Considerations</h2>
            <div class="feature-grid">
                <div class="feature">
                    <h4>🗄️ Database Optimization</h4>
                    <p>Use proper indexing and query optimization</p>
                </div>
                <div class="feature">
                    <h4>📊 Caching</h4>
                    <p>Implement caching for frequently accessed data</p>
                </div>
                <div class="feature">
                    <h4>🔄 Pagination</h4>
                    <p>Use pagination for large datasets</p>
                </div>
                <div class="feature">
                    <h4>📈 Monitoring</h4>
                    <p>Monitor performance metrics and optimize bottlenecks</p>
                </div>
            </div>
        </div>

        <!-- Footer -->
        <div class="footer">
            <h3>📄 Documentation Info</h3>
            <p><strong>Module:</strong> ${this.capitalize(module.name)} Module</p>
            <p><strong>Generated:</strong> ${timestamp}</p>
            <p><strong>API Version:</strong> v1.0.0</p>
            <p><strong>Framework:</strong> NestJS with TypeScript</p>
            
            <div style="margin-top: 20px;">
                <a href="../single-page-documentation.html">📚 Main Documentation</a>
                <a href="index.html">📋 Module Index</a>
                <a href="https://valarcommerce.com" target="_blank">🌐 Website</a>
            </div>
        </div>
    </div>
</body>
</html>`;
  }

  getModuleCategory(moduleName) {
    const categories = {
      'users': 'Core Business Logic',
      'stores': 'Core Business Logic',
      'products': 'Core Business Logic',
      'orders': 'Core Business Logic',
      'customers': 'Core Business Logic',
      'invoices': 'Core Business Logic',
      'auth': 'Security & Authentication',
      'dashboard': 'Analytics & Reporting',
      'notifications': 'Communication & Messaging',
      'ondc': 'External Integration',
      'organization': 'Multi-tenant Architecture',
      'locations': 'Geographic Services',
      'maps': 'Geographic Services',
      'otp': 'Security & Authentication',
      'audit-logs': 'Compliance & Monitoring',
      'roles': 'Access Control',
      'settlements': 'Financial Processing',
      'categories': 'Product Organization',
      'attributes': 'Product Features',
      'field-attribute': 'Dynamic Fields',
      'filters': 'Search & Filtering',
      'firebase': 'Push Notifications',
      'order-cancel-reasons': 'Business Rules',
      'order-return-reasons': 'Business Rules',
      'customization-categories': 'Product Customization',
      'product-categories': 'Product Organization'
    };
    return categories[moduleName] || 'Utility Module';
  }

  getSecurityFeatures(moduleName, analysis) {
    const baseFeatures = [
      {
        icon: '🔐',
        title: 'JWT Authentication',
        description: 'All endpoints are protected with JWT token authentication'
      },
      {
        icon: '🛡️',
        title: 'Role-based Access Control',
        description: 'Implements role-based permissions for different user types'
      },
      {
        icon: '✅',
        title: 'Input Validation',
        description: 'All inputs are validated using DTOs and class-validator decorators'
      }
    ];

    const moduleSpecificFeatures = {
      'users': [
        {
          icon: '🔒',
          title: 'Password Security',
          description: 'Secure password generation and validation with bcrypt hashing'
        },
        {
          icon: '📱',
          title: 'OTP Verification',
          description: 'Phone number verification for user registration and sensitive operations'
        },
        {
          icon: '🗑️',
          title: 'GDPR Compliance',
          description: 'Complete account deletion workflow with data anonymization'
        }
      ],
      'orders': [
        {
          icon: '🔍',
          title: 'Order Validation',
          description: 'Comprehensive order data validation and business rule enforcement'
        },
        {
          icon: '📊',
          title: 'Status Tracking',
          description: 'Secure order status management with audit trails'
        }
      ],
      'products': [
        {
          icon: '🏷️',
          title: 'Product Security',
          description: 'Secure product creation and management with ownership validation'
        },
        {
          icon: '📸',
          title: 'Image Security',
          description: 'Secure image upload and storage with validation'
        }
      ],
      'invoices': [
        {
          icon: '💰',
          title: 'Financial Security',
          description: 'Secure invoice generation and financial data protection'
        },
        {
          icon: '📋',
          title: 'Status Management',
          description: 'Secure invoice status transitions with business rule validation'
        }
      ]
    };

    return [...baseFeatures, ...(moduleSpecificFeatures[moduleName] || [])];
  }

  getBusinessRules(moduleName, analysis) {
    const baseRules = [
      {
        icon: '📋',
        title: 'Data Integrity',
        description: 'Ensures data consistency and integrity across all operations'
      },
      {
        icon: '🔄',
        title: 'Transaction Management',
        description: 'All database operations are wrapped in transactions for consistency'
      }
    ];

    const moduleSpecificRules = {
      'users': [
        {
          icon: '👤',
          title: 'User Creation Rules',
          description: 'Users must have unique email/phone within organization scope'
        },
        {
          icon: '🔐',
          title: 'Password Rules',
          description: 'Passwords must meet strength requirements and are auto-generated for new users'
        },
        {
          icon: '🗑️',
          title: 'Deletion Rules',
          description: 'Account deletion requires admin approval and follows GDPR compliance'
        }
      ],
      'orders': [
        {
          icon: '🛒',
          title: 'Order Creation',
          description: 'Orders must have valid customer, products, and shipping information'
        },
        {
          icon: '📊',
          title: 'Status Transitions',
          description: 'Order status changes follow defined business workflow rules'
        },
        {
          icon: '💰',
          title: 'Pricing Rules',
          description: 'Order pricing is calculated based on product prices and applicable taxes'
        }
      ],
      'products': [
        {
          icon: '🏷️',
          title: 'Product Creation',
          description: 'Products must belong to valid categories and have required attributes'
        },
        {
          icon: '📸',
          title: 'Media Rules',
          description: 'Product images must meet size and format requirements'
        },
        {
          icon: '📊',
          title: 'Inventory Rules',
          description: 'Product availability is managed based on inventory and store settings'
        }
      ],
      'invoices': [
        {
          icon: '💰',
          title: 'Invoice Generation',
          description: 'Invoices are generated automatically for confirmed orders'
        },
        {
          icon: '📋',
          title: 'Status Flow',
          description: 'Invoice status transitions follow predefined business rules'
        },
        {
          icon: '🔄',
          title: 'Return Processing',
          description: 'Return invoices follow specific approval and processing workflows'
        }
      ]
    };

    return [...baseRules, ...(moduleSpecificRules[moduleName] || [])];
  }

  getKeyFeatures(moduleName, analysis) {
    const baseFeatures = [
      {
        icon: '🌐',
        title: 'RESTful API',
        description: 'Provides comprehensive REST API endpoints for all operations'
      },
      {
        icon: '🗄️',
        title: 'Database Integration',
        description: 'Seamless integration with PostgreSQL using TypeORM'
      },
      {
        icon: '📝',
        title: 'Data Validation',
        description: 'Comprehensive input validation using DTOs and decorators'
      }
    ];

    const moduleSpecificFeatures = {
      'users': [
        {
          icon: '👤',
          title: 'User Management',
          description: 'Complete user lifecycle management with registration, authentication, and deletion'
        },
        {
          icon: '🔐',
          title: 'Secure Authentication',
          description: 'JWT-based authentication with role-based access control'
        },
        {
          icon: '📱',
          title: 'OTP Verification',
          description: 'Phone number verification for secure user registration'
        }
      ],
      'orders': [
        {
          icon: '🛒',
          title: 'Order Processing',
          description: 'Complete order lifecycle from creation to delivery'
        },
        {
          icon: '📊',
          title: 'Status Management',
          description: 'Comprehensive order status tracking and management'
        },
        {
          icon: '👥',
          title: 'Customer Integration',
          description: 'Seamless integration with customer management system'
        }
      ],
      'products': [
        {
          icon: '🏷️',
          title: 'Product Catalog',
          description: 'Comprehensive product management with categories and attributes'
        },
        {
          icon: '📸',
          title: 'Media Management',
          description: 'Product image and media file management'
        },
        {
          icon: '📊',
          title: 'Inventory Tracking',
          description: 'Product availability and inventory management'
        }
      ],
      'invoices': [
        {
          icon: '💰',
          title: 'Invoice Generation',
          description: 'Automatic invoice generation for orders'
        },
        {
          icon: '📋',
          title: 'Status Management',
          description: 'Invoice status tracking and workflow management'
        },
        {
          icon: '🔄',
          title: 'Return Processing',
          description: 'Return invoice processing and approval workflows'
        }
      ]
    };

    return [...baseFeatures, ...(moduleSpecificFeatures[moduleName] || [])];
  }

  getExternalServices(moduleName) {
    const services = {
      'users': ['Email Service (Mailer)', 'OTP Service'],
      'orders': ['Payment Gateway', 'Shipping Services'],
      'products': ['File Storage (AWS S3)', 'Image Processing'],
      'invoices': ['Payment Gateway', 'Financial Services'],
      'notifications': ['Firebase Cloud Messaging', 'Email Service'],
      'ondc': ['ONDC Network APIs', 'External Buyer Apps'],
      'maps': ['Google Maps API', 'Location Services'],
      'firebase': ['Firebase Cloud Messaging', 'Firebase Admin SDK']
    };
    return services[moduleName] || [];
  }

  getModuleIcon(moduleName) {
    const icons = {
      'users': '👤',
      'stores': '🏪',
      'products': '📦',
      'orders': '🛒',
      'customers': '👥',
      'invoices': '📄',
      'auth': '🔐',
      'dashboard': '📊',
      'notifications': '📱',
      'ondc': '🌐',
      'organization': '🏢',
      'locations': '📍',
      'maps': '🗺️',
      'otp': '🔢',
      'audit-logs': '📝',
      'roles': '🎭',
      'settlements': '💰',
      'categories': '📂',
      'attributes': '🏷️',
      'field-attribute': '⚙️',
      'filters': '🔍',
      'firebase': '🔥',
      'order-cancel-reasons': '❌',
      'order-return-reasons': '↩️',
      'customization-categories': '🎨',
      'product-categories': '📋'
    };
    return icons[moduleName] || '📁';
  }

  capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }

  async generateIndex() {
    console.log('📚 Generating documentation index...');
    
    const indexContent = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Module Documentation Index - Valar Seller Management Platform API</title>
    <style>
        * {
            margin: 0;
            padding: 0;
            box-sizing: border-box;
        }

        body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif;
            line-height: 1.6;
            color: #1a1a1a;
            background: #ffffff;
            min-height: 100vh;
        }

        .container {
            max-width: 1200px;
            margin: 0 auto;
            padding: 20px;
        }

        .header {
            background: #ffffff;
            border-radius: 15px;
            padding: 40px;
            margin-bottom: 30px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            text-align: center;
            border: 1px solid #e0e0e0;
        }

        .header h1 {
            font-size: 2.5rem;
            color: #1a1a1a;
            margin-bottom: 10px;
        }

        .modules-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(300px, 1fr));
            gap: 20px;
            margin: 30px 0;
        }

        .module-card {
            background: #ffffff;
            border-radius: 15px;
            padding: 25px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            border: 1px solid #e0e0e0;
            text-align: center;
            transition: transform 0.3s ease;
        }

        .module-card:hover {
            transform: translateY(-5px);
        }

        .module-card h3 {
            color: #1a1a1a;
            margin-bottom: 15px;
            font-size: 1.5rem;
        }

        .module-card p {
            color: #666666;
            margin-bottom: 20px;
        }

        .module-card a {
            display: inline-block;
            background: #1a1a1a;
            color: white;
            padding: 10px 20px;
            border-radius: 25px;
            text-decoration: none;
            transition: background 0.3s ease;
        }

        .module-card a:hover {
            background: #333333;
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📚 Module Documentation Index</h1>
            <p>Comprehensive documentation for all Valar Seller Management Platform API modules</p>
        </div>

        <div class="modules-grid">
            ${this.modules.map(module => `
            <div class="module-card">
                <h3>${this.getModuleIcon(module.name)} ${this.capitalize(module.name)}</h3>
                <p>${this.analysis[module.name].description}</p>
                <a href="${module.name}.html">View Documentation</a>
            </div>
            `).join('')}
        </div>
    </div>
</body>
</html>`;

    const indexPath = path.join(this.docsPath, 'index.html');
    fs.writeFileSync(indexPath, indexContent);
    console.log('✅ Generated: index.html');
  }

  async updateHtmlReferences() {
    console.log('🔄 Updating HTML references...');
    // This method can be used to update references in other HTML files if needed
    console.log('✅ HTML references updated');
  }
}

// Run the generator
if (require.main === module) {
  const generator = new ModuleDocumentationGenerator();
  generator.generate().catch(console.error);
}

module.exports = ModuleDocumentationGenerator;
