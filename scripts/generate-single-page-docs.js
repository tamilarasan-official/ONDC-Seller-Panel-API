#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

/**
 * Single Page Documentation Generator
 * Creates a professional single-page documentation with left sidebar navigation
 */

class SinglePageDocumentationGenerator {
  constructor() {
    this.srcPath = path.join(__dirname, '../src');
    this.docsPath = path.join(__dirname, '../docs');
    this.modules = [];
    this.analysis = {};
  }

  async generate() {
    console.log('🚀 Generating Single Page Documentation...\n');
    
    try {
      await this.discoverModules();
      await this.analyzeModules();
      await this.generateSinglePageDocumentation();
      
      console.log('\n✅ Single Page Documentation Generated Successfully!');
      console.log('📁 Generated: docs/single-page-documentation.html');
      
    } catch (error) {
      console.error('❌ Error generating documentation:', error.message);
      process.exit(1);
    }
  }

  async discoverModules() {
    console.log('🔍 Discovering modules...');
    
    const entries = fs.readdirSync(this.srcPath, { withFileTypes: true });
    
    this.modules = entries
      .filter(entry => entry.isDirectory() && !['config', 'shared', 'templates', 'migrations'].includes(entry.name))
      .map(entry => ({
        name: entry.name,
        path: path.join(this.srcPath, entry.name),
        files: this.getModuleFiles(path.join(this.srcPath, entry.name))
      }));

    console.log(`📦 Found ${this.modules.length} modules\n`);
  }

  getModuleFiles(modulePath) {
    const files = [];
    
    const scanDirectory = (dir, prefix = '') => {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      
      entries.forEach(entry => {
        const fullPath = path.join(dir, entry.name);
        const relativePath = path.join(prefix, entry.name);
        
        if (entry.isDirectory() && !['node_modules', '.git'].includes(entry.name)) {
          scanDirectory(fullPath, relativePath);
        } else if (entry.isFile() && entry.name.endsWith('.ts')) {
          files.push({
            name: entry.name,
            path: relativePath,
            fullPath: fullPath,
            type: this.getFileType(entry.name, relativePath)
          });
        }
      });
    };

    scanDirectory(modulePath);
    return files;
  }

  getFileType(fileName, relativePath) {
    if (fileName.includes('.controller.')) return 'controller';
    if (fileName.includes('.service.')) return 'service';
    if (fileName.includes('.entity.')) return 'entity';
    if (fileName.includes('.dto.')) return 'dto';
    if (fileName.includes('.module.')) return 'module';
    if (fileName.includes('.spec.')) return 'test';
    if (relativePath.includes('dto/')) return 'dto';
    if (relativePath.includes('entities/')) return 'entity';
    return 'other';
  }

  async analyzeModules() {
    console.log('🔬 Analyzing modules...\n');
    
    for (const module of this.modules) {
      console.log(`📊 Analyzing ${module.name}...`);
      
      const analysis = await this.analyzeModule(module);
      this.analysis[module.name] = analysis;
      
      console.log(`   ✅ Found ${analysis.endpoints.length} endpoints, ${analysis.entities.length} entities, ${analysis.dtos.length} DTOs`);
    }
    
    console.log('');
  }

  async analyzeModule(module) {
    const analysis = {
      name: module.name,
      description: this.getModuleDescription(module.name),
      endpoints: [],
      entities: [],
      dtos: [],
      services: [],
      dependencies: [],
      businessLogic: [],
      securityFeatures: [],
      workflows: [],
      errorHandling: [],
      improvements: [],
      interconnections: []
    };

    // Analyze each file
    module.files.forEach(file => {
      const content = fs.readFileSync(file.fullPath, 'utf8');
      
      switch (file.type) {
        case 'controller':
          analysis.endpoints.push(...this.extractEndpoints(content, file.name));
          break;
        case 'entity':
          analysis.entities.push(...this.extractEntities(content, file.name));
          break;
        case 'dto':
          analysis.dtos.push(...this.extractDtos(content, file.name));
          break;
        case 'service':
          analysis.services.push(...this.extractServices(content, file.name));
          analysis.businessLogic.push(...this.extractBusinessLogic(content));
          analysis.securityFeatures.push(...this.extractSecurityFeatures(content));
          analysis.errorHandling.push(...this.extractErrorHandling(content));
          break;
      }
    });

    // Analyze interconnections
    analysis.interconnections = this.analyzeInterconnections(module.name);
    
    // Generate improvement suggestions
    analysis.improvements = this.generateImprovements(analysis);
    
    // Generate workflows
    analysis.workflows = this.generateWorkflows(module.name, analysis);

    return analysis;
  }

  getModuleDescription(moduleName) {
    const descriptions = {
      'users': 'User management, authentication, profiles, and account deletion with GDPR compliance',
      'stores': 'Store management, settings, configurations, and multi-tenant store operations',
      'products': 'Product catalog management, variants, attributes, inventory, and category associations',
      'orders': 'Order processing, status tracking, fulfillment, and customer order management',
      'customers': 'Customer data management, addresses, order history, and relationship tracking',
      'invoices': 'Invoice generation, PDF creation, financial tracking, and settlement management',
      'auth': 'JWT authentication, login, session management, and authorization services',
      'dashboard': 'Analytics, reporting, business intelligence, and data visualization',
      'notifications': 'Firebase push notifications, email alerts, and communication management',
      'ondc': 'ONDC protocol compliance, integration, and marketplace connectivity',
      'organization': 'Multi-tenant organization management and data isolation',
      'locations': 'Geographic data management, location services, and address handling',
      'settlements': 'Financial settlements, payment processing, and transaction management',
      'categories': 'Product categorization, hierarchical structures, and catalog organization',
      'attributes': 'Product attributes, specifications, and metadata management',
      'filters': 'Advanced filtering, search capabilities, and data querying',
      'audit-logs': 'Comprehensive audit trail, logging, and compliance tracking',
      'otp': 'SMS and email OTP verification for security and validation',
      'maps': 'Geographic services, mapping integration, and location-based features',
      'field-attribute': 'Dynamic field management and attribute customization',
      'customization-categories': 'Custom category management and personalization',
      'order-cancel-reasons': 'Order cancellation reasons and workflow management',
      'order-return-reasons': 'Order return reasons and return processing',
      'product-categories': 'Product-category associations and catalog management',
      'firebase': 'Firebase integration, configuration, and cloud messaging services',
      'roles': 'Role-based access control, permissions, and authorization management'
    };

    return descriptions[moduleName] || `Core functionality for ${moduleName} management and operations`;
  }

  extractEndpoints(content, fileName) {
    const endpoints = [];
    const endpointRegex = /@(Get|Post|Put|Patch|Delete)\(['"`]([^'"`]*)['"`]\)/g;
    
    let match;
    while ((match = endpointRegex.exec(content)) !== null) {
      const method = match[1].toUpperCase();
      const path = match[2];
      
      endpoints.push({
        method,
        path,
        file: fileName,
        fullPath: `${method} ${path}`
      });
    }
    
    return endpoints;
  }

  extractEntities(content, fileName) {
    const entities = [];
    const entityRegex = /@Entity\(['"`]?([^'"`)]*)['"`]?\)/g;
    const classRegex = /export class (\w+)/g;
    
    let entityMatch;
    while ((entityMatch = entityRegex.exec(content)) !== null) {
      const classMatch = content.match(classRegex);
      if (classMatch) {
        entities.push({
          name: classMatch[0].replace('export class ', ''),
          tableName: entityMatch[1] || null,
          file: fileName
        });
      }
    }
    
    return entities;
  }

  extractDtos(content, fileName) {
    const dtos = [];
    const classRegex = /export class (\w+Dto)/g;
    
    let match;
    while ((match = classRegex.exec(content)) !== null) {
      dtos.push({
        name: match[1],
        file: fileName
      });
    }
    
    return dtos;
  }

  extractServices(content, fileName) {
    const services = [];
    const classRegex = /export class (\w+Service)/g;
    
    let match;
    while ((match = classRegex.exec(content)) !== null) {
      services.push({
        name: match[1],
        file: fileName
      });
    }
    
    return services;
  }

  extractBusinessLogic(content) {
    const logic = [];
    const asyncMethods = content.match(/async (\w+)\([^)]*\)/g) || [];
    asyncMethods.forEach(method => {
      logic.push({
        type: 'async_method',
        method: method.replace('async ', ''),
        description: 'Asynchronous business logic method'
      });
    });
    return logic;
  }

  extractSecurityFeatures(content) {
    const security = [];
    
    if (content.includes('@UseGuards')) {
      security.push({
        type: 'jwt_protection',
        description: 'JWT authentication guard protection'
      });
    }
    
    if (content.includes('bcrypt')) {
      security.push({
        type: 'password_hashing',
        description: 'Password hashing with bcrypt'
      });
    }
    
    if (content.includes('@IsEmail') || content.includes('@IsNotEmpty')) {
      security.push({
        type: 'input_validation',
        description: 'Input validation and sanitization'
      });
    }
    
    return security;
  }

  extractErrorHandling(content) {
    const errors = [];
    
    if (content.includes('throw new')) {
      errors.push({
        type: 'custom_errors',
        description: 'Custom error throwing and handling'
      });
    }
    
    if (content.includes('try {') && content.includes('catch')) {
      errors.push({
        type: 'try_catch',
        description: 'Try-catch error handling'
      });
    }
    
    return errors;
  }

  analyzeInterconnections(moduleName) {
    const interconnections = [];
    
    const commonConnections = {
      'users': ['auth', 'stores', 'roles', 'notifications'],
      'stores': ['users', 'products', 'orders', 'organization'],
      'products': ['stores', 'categories', 'orders', 'attributes'],
      'orders': ['users', 'stores', 'products', 'customers', 'invoices'],
      'customers': ['orders', 'stores'],
      'invoices': ['orders', 'settlements'],
      'auth': ['users', 'roles'],
      'notifications': ['users', 'stores', 'orders'],
      'dashboard': ['orders', 'products', 'users', 'stores'],
      'ondc': ['orders', 'products', 'stores']
    };
    
    return commonConnections[moduleName] || [];
  }

  generateImprovements(analysis) {
    const improvements = [];
    
    if (!analysis.securityFeatures.some(s => s.type === 'jwt_protection')) {
      improvements.push({
        type: 'security',
        priority: 'high',
        description: 'Add JWT authentication guards to protect endpoints',
        suggestion: 'Implement @UseGuards(JwtAuthGuard) decorators'
      });
    }
    
    if (analysis.dtos.length === 0) {
      improvements.push({
        type: 'validation',
        priority: 'medium',
        description: 'Add DTOs for request/response validation',
        suggestion: 'Create DTOs with class-validator decorators'
      });
    }
    
    if (!analysis.errorHandling.some(e => e.type === 'custom_errors')) {
      improvements.push({
        type: 'error_handling',
        priority: 'medium',
        description: 'Implement custom error handling',
        suggestion: 'Add custom exceptions and error responses'
      });
    }
    
    return improvements;
  }

  generateWorkflows(moduleName, analysis) {
    const workflows = [];
    
    const commonWorkflows = {
      'users': [
        {
          name: 'User Registration',
          steps: ['Validate input', 'Check uniqueness', 'Hash password', 'Save user', 'Send welcome email'],
          type: 'creation'
        },
        {
          name: 'Password Change',
          steps: ['Verify old password', 'Validate new password', 'Hash new password', 'Update database'],
          type: 'security'
        }
      ],
      'orders': [
        {
          name: 'Order Processing',
          steps: ['Create order', 'Validate inventory', 'Process payment', 'Update status', 'Send notifications'],
          type: 'business'
        }
      ],
      'products': [
        {
          name: 'Product Creation',
          steps: ['Validate input', 'Upload images', 'Create variants', 'Update inventory', 'Publish product'],
          type: 'creation'
        }
      ]
    };
    
    return commonWorkflows[moduleName] || [];
  }

  async generateSinglePageDocumentation() {
    console.log('📝 Generating single page documentation...');
    
    const timestamp = new Date().toISOString().split('T')[0];
    const totalEndpoints = Object.values(this.analysis).reduce((sum, analysis) => sum + analysis.endpoints.length, 0);
    const totalEntities = Object.values(this.analysis).reduce((sum, analysis) => sum + analysis.entities.length, 0);
    const totalDtos = Object.values(this.analysis).reduce((sum, analysis) => sum + analysis.dtos.length, 0);
    
    const content = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Valar Seller Management Platform API - Documentation</title>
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
            overflow-x: hidden;
        }

        /* Layout */
        .doc-container {
            display: flex;
            min-height: 100vh;
        }

        /* Sidebar */
        .sidebar {
            width: 280px;
            background: #1a1a1a;
            color: #ffffff;
            position: fixed;
            height: 100vh;
            overflow-y: auto;
            z-index: 1000;
            box-shadow: 2px 0 10px rgba(0,0,0,0.3);
        }

        .sidebar-header {
            padding: 20px;
            background: #000000;
            border-bottom: 1px solid #333333;
        }

        .sidebar-header h1 {
            font-size: 1.2rem;
            margin-bottom: 5px;
            color: #ffffff;
        }

        .sidebar-header p {
            font-size: 0.85rem;
            color: #cccccc;
        }

        .logo-container {
            text-align: center;
            margin-bottom: 15px;
            padding: 10px;
        }

        .valar-logo {
            max-width: 140px;
            height: auto;
            min-height: 50px;
            background: white;
            border-radius: 8px;
            padding: 12px;
            object-fit: contain;
            image-rendering: -webkit-optimize-contrast;
            image-rendering: crisp-edges;
            filter: none;
            display: block;
            margin: 0 auto;
        }

        .sidebar-nav {
            padding: 20px 0;
        }

        .nav-section {
            margin-bottom: 20px;
        }

        .nav-section-title {
            padding: 10px 20px;
            font-size: 0.9rem;
            font-weight: 600;
            color: #95a5a6;
            text-transform: uppercase;
            letter-spacing: 0.5px;
            border-bottom: 1px solid #34495e;
            margin-bottom: 10px;
        }

        .nav-item {
            display: block;
            padding: 12px 20px;
            color: #ecf0f1;
            text-decoration: none;
            transition: all 0.3s ease;
            border-left: 3px solid transparent;
            font-size: 0.9rem;
        }

        .nav-item:hover {
            background: #34495e;
            border-left-color: #3498db;
            color: #3498db;
        }

        .nav-item.active {
            background: #333333;
            border-left-color: #ffffff;
            color: #ffffff;
        }

        .nav-subitem {
            padding-left: 40px;
            font-size: 0.85rem;
            color: #cccccc;
        }

        /* Main Content */
        .main-content {
            flex: 1;
            margin-left: 280px;
            padding: 0;
        }

        .content-section {
            display: none;
            padding: 40px;
            max-width: 1000px;
            margin: 0 auto;
        }

        .content-section.active {
            display: block;
        }

        /* Header */
        .section-header {
            margin-bottom: 30px;
            padding-bottom: 20px;
            border-bottom: 2px solid #000000;
        }

        .section-header h1 {
            font-size: 2.5rem;
            color: #1a1a1a;
            margin-bottom: 10px;
        }

        .section-header p {
            font-size: 1.1rem;
            color: #666666;
        }

        /* Stats */
        .stats-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr));
            gap: 20px;
            margin: 30px 0;
        }

        .stat-card {
            background: white;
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

        /* Module Cards */
        .modules-grid {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(350px, 1fr));
            gap: 25px;
            margin: 30px 0;
        }

        .module-card {
            background: white;
            border-radius: 12px;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
            overflow: hidden;
            transition: transform 0.3s ease, box-shadow 0.3s ease;
        }

        .module-card:hover {
            transform: translateY(-5px);
            box-shadow: 0 10px 25px rgba(0,0,0,0.15);
        }

        .module-header {
            background: #1a1a1a;
            color: white;
            padding: 20px;
        }

        .module-header h3 {
            font-size: 1.3rem;
            margin-bottom: 5px;
        }

        .module-header p {
            font-size: 0.9rem;
            opacity: 0.9;
        }

        .module-content {
            padding: 20px;
        }

        .module-stats {
            display: flex;
            gap: 15px;
            margin: 15px 0;
            flex-wrap: wrap;
        }

        .module-stat {
            background: #ecf0f1;
            padding: 8px 12px;
            border-radius: 20px;
            font-size: 0.8rem;
            font-weight: 600;
            color: #2c3e50;
        }

        .module-description {
            color: #7f8c8d;
            font-size: 0.9rem;
            margin-bottom: 15px;
        }

        /* API Endpoints */
        .endpoint-list {
            margin: 20px 0;
        }

        .endpoint-item {
            background: white;
            border-radius: 8px;
            padding: 15px;
            margin: 10px 0;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            border-left: 4px solid #3498db;
        }

        .endpoint-method {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 4px;
            font-weight: bold;
            font-size: 0.8rem;
            margin-right: 10px;
        }

        .method-get { background: #d4edda; color: #155724; }
        .method-post { background: #d1ecf1; color: #0c5460; }
        .method-put { background: #fff3cd; color: #856404; }
        .method-patch { background: #ffeaa7; color: #6c5ce7; }
        .method-delete { background: #f8d7da; color: #721c24; }

        /* Tables */
        .table-container {
            background: white;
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
            border-bottom: 1px solid #ecf0f1;
        }

        th {
            background: #1a1a1a;
            color: white;
            font-weight: 600;
        }

        tr:hover {
            background: #f8f9fa;
        }

        /* Code Blocks */
        .code-block {
            background: #2c3e50;
            color: #ecf0f1;
            padding: 20px;
            border-radius: 8px;
            overflow-x: auto;
            margin: 15px 0;
            font-family: 'Courier New', monospace;
            font-size: 0.9rem;
        }

        /* Improvements */
        .improvement-list {
            margin: 20px 0;
        }

        .improvement-item {
            background: white;
            border-radius: 8px;
            padding: 20px;
            margin: 15px 0;
            box-shadow: 0 2px 8px rgba(0,0,0,0.1);
            border-left: 4px solid #f39c12;
        }

        .improvement-item.high {
            border-left-color: #e74c3c;
        }

        .improvement-item.medium {
            border-left-color: #f39c12;
        }

        .improvement-item.low {
            border-left-color: #27ae60;
        }

        .improvement-header {
            display: flex;
            justify-content: between;
            align-items: center;
            margin-bottom: 10px;
        }

        .improvement-title {
            font-weight: 600;
            color: #2c3e50;
        }

        .improvement-priority {
            padding: 4px 8px;
            border-radius: 12px;
            font-size: 0.8rem;
            font-weight: 600;
            text-transform: uppercase;
        }

        .priority-high { background: #e74c3c; color: white; }
        .priority-medium { background: #f39c12; color: white; }
        .priority-low { background: #27ae60; color: white; }

        /* Responsive */
        @media (max-width: 768px) {
            .sidebar {
                transform: translateX(-100%);
                transition: transform 0.3s ease;
            }

            .sidebar.open {
                transform: translateX(0);
            }

            .main-content {
                margin-left: 0;
            }

            .content-section {
                padding: 20px;
            }

            .modules-grid {
                grid-template-columns: 1fr;
            }

            .stats-grid {
                grid-template-columns: repeat(2, 1fr);
            }
        }

        /* Mobile Menu Toggle */
        .mobile-menu-toggle {
            display: none;
            position: fixed;
            top: 20px;
            left: 20px;
            z-index: 1001;
            background: #3498db;
            color: white;
            border: none;
            padding: 10px;
            border-radius: 5px;
            cursor: pointer;
        }

        @media (max-width: 768px) {
            .mobile-menu-toggle {
                display: block;
            }
        }

        /* Search */
        .search-container {
            padding: 20px;
            background: #34495e;
        }

        .search-input {
            width: 100%;
            padding: 10px;
            border: none;
            border-radius: 5px;
            background: #2c3e50;
            color: white;
            font-size: 0.9rem;
        }

        .search-input::placeholder {
            color: #95a5a6;
        }

        /* Scroll to top */
        .scroll-to-top {
            position: fixed;
            bottom: 30px;
            right: 30px;
            background: #3498db;
            color: white;
            border: none;
            padding: 15px;
            border-radius: 50%;
            cursor: pointer;
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
            display: none;
        }

        .scroll-to-top.show {
            display: block;
        }

        /* Architecture Flow */
        .architecture-flow {
            background: white;
            border-radius: 15px;
            padding: 30px;
            margin: 20px 0;
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
        }

        .flow-layer {
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin: 20px 0;
            flex-wrap: wrap;
            gap: 15px;
        }

        .flow-item {
            background: #ffffff;
            border-radius: 12px;
            padding: 20px;
            text-align: center;
            min-width: 150px;
            box-shadow: 0 3px 10px rgba(0,0,0,0.1);
            transition: transform 0.3s ease, box-shadow 0.3s ease;
            border-left: 4px solid #000000;
            border: 1px solid #e0e0e0;
        }

        .flow-item:hover {
            transform: translateY(-3px);
            box-shadow: 0 8px 20px rgba(0,0,0,0.15);
        }

        .flow-item.frontend {
            border-left-color: #333333;
        }

        .flow-item.api-gateway {
            border-left-color: #666666;
        }

        .flow-item.auth {
            border-left-color: #999999;
        }

        .flow-item.business {
            border-left-color: #000000;
        }

        .flow-item.core-modules {
            border-left-color: #333333;
        }

        .flow-item.database {
            border-left-color: #666666;
        }

        .flow-item.external {
            border-left-color: #999999;
        }

        .flow-item.notifications {
            border-left-color: #000000;
        }

        .flow-item.storage {
            border-left-color: #333333;
        }

        .flow-icon {
            font-size: 2rem;
            margin-bottom: 10px;
        }

        .flow-item h4 {
            color: #1a1a1a;
            margin-bottom: 5px;
            font-size: 1rem;
        }

        .flow-item p {
            color: #666666;
            font-size: 0.85rem;
            margin: 0;
        }

        .flow-arrow {
            font-size: 1.5rem;
            color: #000000;
            font-weight: bold;
            margin: 0 10px;
        }

        .flow-arrow-vertical {
            font-size: 2rem;
            color: #000000;
            font-weight: bold;
            text-align: center;
            margin: 15px 0;
        }

        @media (max-width: 768px) {
            .flow-layer {
                flex-direction: column;
                align-items: center;
            }

            .flow-arrow {
                transform: rotate(90deg);
                margin: 10px 0;
            }

            .flow-item {
                min-width: 200px;
            }
        }

        /* Module Documentation Link */
        .module-doc-link {
            display: inline-block;
            background: #000000;
            color: white;
            padding: 12px 24px;
            border-radius: 25px;
            text-decoration: none;
            font-weight: 600;
            transition: all 0.3s ease;
            border: 2px solid #000000;
        }

        .module-doc-link:hover {
            background: white;
            color: #000000;
            transform: translateY(-2px);
            box-shadow: 0 5px 15px rgba(0,0,0,0.2);
        }
    </style>
</head>
<body>
    <!-- Mobile Menu Toggle -->
    <button class="mobile-menu-toggle" onclick="toggleSidebar()">☰</button>

    <div class="doc-container">
        <!-- Sidebar -->
        <nav class="sidebar" id="sidebar">
            <div class="sidebar-header">
                <div class="logo-container">
                    <img src="https://sqc-bucket.in-maa-1.linodeobjects.com/valar_logo_color.svg" alt="Valar Logo" class="valar-logo">
                </div>
                <h1>Valar Seller Management Platform API</h1>
                <p>Complete Module Documentation</p>
            </div>

            <div class="search-container">
                <input type="text" class="search-input" placeholder="Search modules..." onkeyup="searchModules(this.value)">
            </div>

            <div class="sidebar-nav">
                <div class="nav-section">
                    <div class="nav-section-title">Overview</div>
                    <a href="#" class="nav-item active" onclick="showSection('overview')">Home</a>
                    <a href="#" class="nav-item" onclick="showSection('statistics')">📊 Statistics</a>
                    <a href="#" class="nav-item" onclick="showSection('architecture')">🏗️ Architecture</a>
                </div>

                <div class="nav-section">
                    <div class="nav-section-title">Core Modules</div>
                    ${this.modules.filter(m => ['users', 'stores', 'products', 'orders', 'customers', 'invoices'].includes(m.name)).map(module => `
                        <a href="#" class="nav-item" onclick="showModule('${module.name}')">${this.getModuleIcon(module.name)} ${this.capitalize(module.name)}</a>
                    `).join('')}
                </div>

                <div class="nav-section">
                    <div class="nav-section-title">Supporting Modules</div>
                    ${this.modules.filter(m => ['auth', 'dashboard', 'notifications', 'ondc', 'organization', 'locations'].includes(m.name)).map(module => `
                        <a href="#" class="nav-item" onclick="showModule('${module.name}')">${this.getModuleIcon(module.name)} ${this.capitalize(module.name)}</a>
                    `).join('')}
                </div>

                <div class="nav-section">
                    <div class="nav-section-title">Utility Modules</div>
                    ${this.modules.filter(m => !['users', 'stores', 'products', 'orders', 'customers', 'invoices', 'auth', 'dashboard', 'notifications', 'ondc', 'organization', 'locations'].includes(m.name)).map(module => `
                        <a href="#" class="nav-item" onclick="showModule('${module.name}')">${this.getModuleIcon(module.name)} ${this.capitalize(module.name)}</a>
                    `).join('')}
                </div>
            </div>
        </nav>

        <!-- Main Content -->
        <main class="main-content">
            <!-- Overview Section -->
            <section id="overview" class="content-section active">
                <div class="section-header">
                    <h1>Welcome to Valar Seller Management Platform API</h1>
                    <p>Comprehensive documentation for all ${this.modules.length} modules</p>
                </div>

                <div class="stats-grid">
                    <div class="stat-card">
                        <h3>${this.modules.length}</h3>
                        <p>Total Modules</p>
                    </div>
                    <div class="stat-card">
                        <h3>${totalEndpoints}</h3>
                        <p>API Endpoints</p>
                    </div>
                    <div class="stat-card">
                        <h3>${totalEntities}</h3>
                        <p>Database Entities</p>
                    </div>
                    <div class="stat-card">
                        <h3>${totalDtos}</h3>
                        <p>Data Transfer Objects</p>
                    </div>
                </div>

                <h2>📋 Module Overview</h2>
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Module</th>
                                <th>Description</th>
                                <th>Endpoints</th>
                                <th>Entities</th>
                                <th>DTOs</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${this.modules.map(module => {
                              const analysis = this.analysis[module.name];
                              return `
                              <tr>
                                  <td><strong>${this.getModuleIcon(module.name)} ${this.capitalize(module.name)}</strong></td>
                                  <td>${analysis.description}</td>
                                  <td>${analysis.endpoints.length}</td>
                                  <td>${analysis.entities.length}</td>
                                  <td>${analysis.dtos.length}</td>
                              </tr>
                              `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>

                <h2>🎯 Quick Start Guide</h2>
                <div class="endpoint-list">
                    <div class="endpoint-item">
                        <h4>📖 How to Navigate</h4>
                        <p>Use the left sidebar to navigate between modules. Each module contains comprehensive documentation including API endpoints, database entities, security features, and improvement areas.</p>
                    </div>
                    <div class="endpoint-item">
                        <h4>🔍 Search Functionality</h4>
                        <p>Use the search box in the sidebar to quickly find any module. Type part of the module name to filter the navigation.</p>
                    </div>
                    <div class="endpoint-item">
                        <h4>📱 Mobile Usage</h4>
                        <p>On mobile devices, tap the hamburger menu (☰) to open the sidebar navigation. The documentation is fully responsive and optimized for all screen sizes.</p>
                    </div>
                </div>
            </section>

            <!-- Statistics Section -->
            <section id="statistics" class="content-section">
                <div class="section-header">
                    <h1>📊 Application Statistics</h1>
                    <p>Comprehensive metrics and analytics for the Valar Seller Management Platform API</p>
                </div>

                <div class="stats-grid">
                    <div class="stat-card">
                        <h3>${this.modules.length}</h3>
                        <p>Total Modules</p>
                    </div>
                    <div class="stat-card">
                        <h3>${totalEndpoints}</h3>
                        <p>API Endpoints</p>
                    </div>
                    <div class="stat-card">
                        <h3>${totalEntities}</h3>
                        <p>Database Entities</p>
                    </div>
                    <div class="stat-card">
                        <h3>${totalDtos}</h3>
                        <p>Data Transfer Objects</p>
                    </div>
                </div>

                <h2>📈 Module Distribution</h2>
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Category</th>
                                <th>Modules</th>
                                <th>Endpoints</th>
                                <th>Entities</th>
                                <th>DTOs</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td><strong>🔑 Core Modules</strong></td>
                                <td>6</td>
                                <td>${this.getCategoryStats(['users', 'stores', 'products', 'orders', 'customers', 'invoices']).endpoints}</td>
                                <td>${this.getCategoryStats(['users', 'stores', 'products', 'orders', 'customers', 'invoices']).entities}</td>
                                <td>${this.getCategoryStats(['users', 'stores', 'products', 'orders', 'customers', 'invoices']).dtos}</td>
                            </tr>
                            <tr>
                                <td><strong>🛠️ Supporting Modules</strong></td>
                                <td>6</td>
                                <td>${this.getCategoryStats(['auth', 'dashboard', 'notifications', 'ondc', 'organization', 'locations']).endpoints}</td>
                                <td>${this.getCategoryStats(['auth', 'dashboard', 'notifications', 'ondc', 'organization', 'locations']).entities}</td>
                                <td>${this.getCategoryStats(['auth', 'dashboard', 'notifications', 'ondc', 'organization', 'locations']).dtos}</td>
                            </tr>
                            <tr>
                                <td><strong>🔧 Utility Modules</strong></td>
                                <td>${this.modules.length - 12}</td>
                                <td>${this.getCategoryStats(this.modules.filter(m => !['users', 'stores', 'products', 'orders', 'customers', 'invoices', 'auth', 'dashboard', 'notifications', 'ondc', 'organization', 'locations'].includes(m.name)).map(m => m.name)).endpoints}</td>
                                <td>${this.getCategoryStats(this.modules.filter(m => !['users', 'stores', 'products', 'orders', 'customers', 'invoices', 'auth', 'dashboard', 'notifications', 'ondc', 'organization', 'locations'].includes(m.name)).map(m => m.name)).entities}</td>
                                <td>${this.getCategoryStats(this.modules.filter(m => !['users', 'stores', 'products', 'orders', 'customers', 'invoices', 'auth', 'dashboard', 'notifications', 'ondc', 'organization', 'locations'].includes(m.name)).map(m => m.name)).dtos}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <h2>🏆 Top Modules by Complexity</h2>
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Rank</th>
                                <th>Module</th>
                                <th>Complexity Score</th>
                                <th>Endpoints</th>
                                <th>Entities</th>
                                <th>DTOs</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${this.modules.map(module => {
                              const analysis = this.analysis[module.name];
                              const complexity = analysis.endpoints.length + analysis.entities.length + analysis.dtos.length;
                              return { module, complexity };
                            }).sort((a, b) => b.complexity - a.complexity).slice(0, 10).map((item, index) => {
                              const analysis = this.analysis[item.module.name];
                              return `
                              <tr>
                                  <td><strong>#${index + 1}</strong></td>
                                  <td>${this.getModuleIcon(item.module.name)} ${this.capitalize(item.module.name)}</td>
                                  <td>${item.complexity}</td>
                                  <td>${analysis.endpoints.length}</td>
                                  <td>${analysis.entities.length}</td>
                                  <td>${analysis.dtos.length}</td>
                              </tr>
                              `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>

                <h2>🔗 Module Interconnections</h2>
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Module</th>
                                <th>Dependencies</th>
                                <th>Integration Level</th>
                            </tr>
                        </thead>
                        <tbody>
                            ${this.modules.map(module => {
                              const analysis = this.analysis[module.name];
                              const depCount = analysis.interconnections.length;
                              let integrationLevel = 'Low';
                              if (depCount > 5) integrationLevel = 'High';
                              else if (depCount > 2) integrationLevel = 'Medium';
                              
                              return `
                              <tr>
                                  <td><strong>${this.getModuleIcon(module.name)} ${this.capitalize(module.name)}</strong></td>
                                  <td>${analysis.interconnections.join(', ') || 'None'}</td>
                                  <td><span class="improvement-priority priority-${integrationLevel.toLowerCase()}">${integrationLevel}</span></td>
                              </tr>
                              `;
                            }).join('')}
                        </tbody>
                    </table>
                </div>
            </section>

            <!-- Architecture Section -->
            <section id="architecture" class="content-section">
                <div class="section-header">
                    <h1>🏗️ Application Architecture</h1>
                    <p>Technical architecture and system design overview</p>
                </div>

                <h2>🎯 System Overview</h2>
                <div class="endpoint-list">
                    <div class="endpoint-item">
                        <h4>🏛️ Architecture Pattern</h4>
                        <p><strong>NestJS Modular Architecture</strong> - The application follows NestJS best practices with clear separation of concerns, dependency injection, and modular design patterns.</p>
                    </div>
                    <div class="endpoint-item">
                        <h4>🗄️ Database Design</h4>
                        <p><strong>TypeORM with PostgreSQL</strong> - Relational database with entity relationships, migrations, and comprehensive data modeling for e-commerce operations.</p>
                    </div>
                    <div class="endpoint-item">
                        <h4>🔐 Security Framework</h4>
                        <p><strong>JWT Authentication</strong> - Secure authentication with role-based access control, input validation, and comprehensive security measures.</p>
                    </div>
                    <div class="endpoint-item">
                        <h4>📡 API Design</h4>
                        <p><strong>RESTful APIs</strong> - Clean REST endpoints with proper HTTP methods, status codes, and comprehensive error handling.</p>
                    </div>
                </div>

                <h2>📁 Module Architecture</h2>
                <div class="modules-grid">
                    ${this.modules.filter(m => ['users', 'stores', 'products', 'orders', 'customers', 'invoices'].includes(m.name)).map(module => {
                      const analysis = this.analysis[module.name];
                      return `
                      <div class="module-card">
                          <div class="module-header">
                              <h3>${this.getModuleIcon(module.name)} ${this.capitalize(module.name)}</h3>
                              <p>Core Business Logic</p>
                          </div>
                          <div class="module-content">
                              <div class="module-stats">
                                  <span class="module-stat">${analysis.endpoints.length} Endpoints</span>
                                  <span class="module-stat">${analysis.entities.length} Entities</span>
                                  <span class="module-stat">${analysis.dtos.length} DTOs</span>
                              </div>
                              <div class="module-description">
                                  ${analysis.description}
                              </div>
                          </div>
                      </div>
                      `;
                    }).join('')}
                </div>

                <h2>🔄 Data Flow Architecture</h2>
                <div class="architecture-flow">
                    <div class="flow-layer">
                        <div class="flow-item frontend">
                            <div class="flow-icon">🖥️</div>
                            <h4>Frontend Application</h4>
                            <p>React/Vue.js UI</p>
                        </div>
                        <div class="flow-arrow">→</div>
                        <div class="flow-item api-gateway">
                            <div class="flow-icon">🌐</div>
                            <h4>API Gateway</h4>
                            <p>NestJS Framework</p>
                        </div>
                        <div class="flow-arrow">→</div>
                        <div class="flow-item auth">
                            <div class="flow-icon">🔐</div>
                            <h4>Auth Service</h4>
                            <p>JWT Authentication</p>
                        </div>
                    </div>
                    
                    <div class="flow-arrow-vertical">↓</div>
                    
                    <div class="flow-layer">
                        <div class="flow-item business">
                            <div class="flow-icon">⚙️</div>
                            <h4>Business Logic</h4>
                            <p>Service Layer</p>
                        </div>
                        <div class="flow-arrow">→</div>
                        <div class="flow-item core-modules">
                            <div class="flow-icon">📦</div>
                            <h4>Core Modules</h4>
                            <p>26 Business Modules</p>
                        </div>
                        <div class="flow-arrow">→</div>
                        <div class="flow-item database">
                            <div class="flow-icon">🗄️</div>
                            <h4>Database</h4>
                            <p>PostgreSQL</p>
                        </div>
                    </div>
                    
                    <div class="flow-arrow-vertical">↓</div>
                    
                    <div class="flow-layer">
                        <div class="flow-item external">
                            <div class="flow-icon">🔗</div>
                            <h4>External Services</h4>
                            <p>ONDC, Payment APIs</p>
                        </div>
                        <div class="flow-arrow">→</div>
                        <div class="flow-item notifications">
                            <div class="flow-icon">📱</div>
                            <h4>Notifications</h4>
                            <p>Firebase FCM</p>
                        </div>
                        <div class="flow-arrow">→</div>
                        <div class="flow-item storage">
                            <div class="flow-icon">☁️</div>
                            <h4>File Storage</h4>
                            <p>AWS S3</p>
                        </div>
                    </div>
                </div>

                <h2>🔧 Technology Stack</h2>
                <div class="table-container">
                    <table>
                        <thead>
                            <tr>
                                <th>Layer</th>
                                <th>Technology</th>
                                <th>Purpose</th>
                                <th>Version</th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr>
                                <td><strong>Backend Framework</strong></td>
                                <td>NestJS</td>
                                <td>Node.js framework with TypeScript</td>
                                <td>v11.0.0</td>
                            </tr>
                            <tr>
                                <td><strong>Database</strong></td>
                                <td>PostgreSQL</td>
                                <td>Primary relational database</td>
                                <td>Latest</td>
                            </tr>
                            <tr>
                                <td><strong>ORM</strong></td>
                                <td>TypeORM</td>
                                <td>Object-relational mapping</td>
                                <td>v0.3.20</td>
                            </tr>
                            <tr>
                                <td><strong>Authentication</strong></td>
                                <td>JWT</td>
                                <td>JSON Web Tokens</td>
                                <td>v9.0.2</td>
                            </tr>
                            <tr>
                                <td><strong>Validation</strong></td>
                                <td>Class Validator</td>
                                <td>Input validation and DTOs</td>
                                <td>v0.14.1</td>
                            </tr>
                            <tr>
                                <td><strong>Notifications</strong></td>
                                <td>Firebase</td>
                                <td>Push notifications</td>
                                <td>v13.5.0</td>
                            </tr>
                            <tr>
                                <td><strong>File Storage</strong></td>
                                <td>AWS S3</td>
                                <td>Cloud file storage</td>
                                <td>v2.1692.0</td>
                            </tr>
                        </tbody>
                    </table>
                </div>

                <h2>🔗 Module Dependencies</h2>
                <div class="endpoint-list">
                    <div class="endpoint-item">
                        <h4>📦 Core Dependencies</h4>
                        <p><strong>Shared Services:</strong> All modules depend on shared utilities, authentication guards, and common DTOs for consistent behavior across the application.</p>
                    </div>
                    <div class="endpoint-item">
                        <h4>🔄 Circular Dependencies</h4>
                        <p><strong>None:</strong> The architecture is designed to prevent circular dependencies through proper service injection and interface-based design patterns.</p>
                    </div>
                    <div class="endpoint-item">
                        <h4>⚡ Performance Optimization</h4>
                        <p><strong>Lazy Loading:</strong> Modules are loaded on-demand to optimize application startup time and memory usage.</p>
                    </div>
                </div>
            </section>

            ${this.modules.map(module => this.generateModuleSection(module, this.analysis[module.name])).join('')}
        </main>
    </div>

    <!-- Scroll to Top Button -->
    <button class="scroll-to-top" onclick="scrollToTop()">↑</button>

    <script>
        let currentSection = 'overview';

        function showSection(sectionId) {
            // Hide all sections
            document.querySelectorAll('.content-section').forEach(section => {
                section.classList.remove('active');
            });

            // Show selected section
            document.getElementById(sectionId).classList.add('active');

            // Update navigation
            document.querySelectorAll('.nav-item').forEach(item => {
                item.classList.remove('active');
            });
            event.target.classList.add('active');

            currentSection = sectionId;
            closeSidebar();
        }

        function showModule(moduleName) {
            // Hide all sections
            document.querySelectorAll('.content-section').forEach(section => {
                section.classList.remove('active');
            });

            // Show module section
            document.getElementById('module-' + moduleName).classList.add('active');

            // Update navigation
            document.querySelectorAll('.nav-item').forEach(item => {
                item.classList.remove('active');
            });
            event.target.classList.add('active');

            currentSection = 'module-' + moduleName;
            closeSidebar();
        }

        function searchModules(query) {
            const navItems = document.querySelectorAll('.nav-item');
            const queryLower = query.toLowerCase();

            navItems.forEach(item => {
                const text = item.textContent.toLowerCase();
                if (text.includes(queryLower)) {
                    item.style.display = 'block';
                } else {
                    item.style.display = query ? 'none' : 'block';
                }
            });
        }

        function toggleSidebar() {
            document.getElementById('sidebar').classList.toggle('open');
        }

        function closeSidebar() {
            document.getElementById('sidebar').classList.remove('open');
        }

        function scrollToTop() {
            window.scrollTo({ top: 0, behavior: 'smooth' });
        }

        // Show scroll to top button when scrolling
        window.addEventListener('scroll', function() {
            const scrollButton = document.querySelector('.scroll-to-top');
            if (window.pageYOffset > 300) {
                scrollButton.classList.add('show');
            } else {
                scrollButton.classList.remove('show');
            }
        });

        // Close sidebar when clicking outside on mobile
        document.addEventListener('click', function(event) {
            const sidebar = document.getElementById('sidebar');
            const toggle = document.querySelector('.mobile-menu-toggle');
            
            if (window.innerWidth <= 768 && 
                !sidebar.contains(event.target) && 
                !toggle.contains(event.target)) {
                sidebar.classList.remove('open');
            }
        });
    </script>
</body>
</html>`;

    fs.writeFileSync(path.join(this.docsPath, 'single-page-documentation.html'), content);
    console.log('✅ Generated single page documentation');
  }

  generateModuleSection(module, analysis) {
    return `
    <!-- ${this.capitalize(module.name)} Module -->
    <section id="module-${module.name}" class="content-section">
        <div class="section-header">
            <h1>${this.getModuleIcon(module.name)} ${this.capitalize(module.name)} Module</h1>
            <p>${analysis.description}</p>
            <div style="margin-top: 20px;">
                <a href="modules/${module.name}.html" class="module-doc-link" target="_blank">
                    📚 View Complete Module Documentation
                </a>
            </div>
        </div>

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

        ${analysis.endpoints.length > 0 ? `
        <h2>🌐 API Endpoints</h2>
        <div class="endpoint-list">
            ${analysis.endpoints.map(endpoint => `
                <div class="endpoint-item">
                    <span class="endpoint-method method-${endpoint.method.toLowerCase()}">${endpoint.method}</span>
                    <code>${endpoint.path}</code>
                    <p style="margin-top: 8px; color: #7f8c8d; font-size: 0.9rem;">File: ${endpoint.file}</p>
                </div>
            `).join('')}
        </div>
        ` : ''}

        ${analysis.entities.length > 0 ? `
        <h2>🗄️ Database Entities</h2>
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
        ` : ''}

        ${analysis.dtos.length > 0 ? `
        <h2>📝 Data Transfer Objects</h2>
        <div class="table-container">
            <table>
                <thead>
                    <tr>
                        <th>DTO Name</th>
                        <th>File</th>
                        <th>Purpose</th>
                    </tr>
                </thead>
                <tbody>
                    ${analysis.dtos.map(dto => `
                        <tr>
                            <td><strong>${dto.name}</strong></td>
                            <td>${dto.file}</td>
                            <td>Data validation and transfer</td>
                        </tr>
                    `).join('')}
                </tbody>
            </table>
        </div>
        ` : ''}

        ${analysis.securityFeatures.length > 0 ? `
        <h2>🔐 Security Features</h2>
        <div class="endpoint-list">
            ${analysis.securityFeatures.map(security => `
                <div class="endpoint-item">
                    <h4>${security.type.replace('_', ' ').toUpperCase()}</h4>
                    <p>${security.description}</p>
                </div>
            `).join('')}
        </div>
        ` : ''}

        ${analysis.improvements.length > 0 ? `
        <h2>🚀 Improvement Areas</h2>
        <div class="improvement-list">
            ${analysis.improvements.map(improvement => `
                <div class="improvement-item ${improvement.priority}">
                    <div class="improvement-header">
                        <span class="improvement-title">${improvement.type.charAt(0).toUpperCase() + improvement.type.slice(1)}</span>
                        <span class="improvement-priority priority-${improvement.priority}">${improvement.priority}</span>
                    </div>
                    <p><strong>Issue:</strong> ${improvement.description}</p>
                    <p><strong>Suggestion:</strong> ${improvement.suggestion}</p>
                </div>
            `).join('')}
        </div>
        ` : ''}

        ${analysis.interconnections.length > 0 ? `
        <h2>🔗 Module Interconnections</h2>
        <div class="endpoint-list">
            ${analysis.interconnections.map(conn => `
                <div class="endpoint-item">
                    <h4>${this.capitalize(conn)}</h4>
                    <p>Interconnected module for data sharing and business logic integration</p>
                </div>
            `).join('')}
        </div>
        ` : ''}
    </section>
    `;
  }

  getModuleIcon(moduleName) {
    const icons = {
      'users': '👤',
      'stores': '🏪',
      'products': '🛍️',
      'orders': '📦',
      'customers': '👥',
      'invoices': '💰',
      'auth': '🔐',
      'dashboard': '📊',
      'notifications': '🔔',
      'ondc': '🌍',
      'organization': '🏢',
      'locations': '📍',
      'settlements': '💳',
      'attributes': '🏷️',
      'filters': '🔍',
      'audit-logs': '📝',
      'otp': '📱',
      'maps': '🗺️',
      'field-attribute': '⚙️',
      'customization-categories': '🎨',
      'order-cancel-reasons': '❌',
      'order-return-reasons': '↩️',
      'product-categories': '📂',
      'firebase': '🔥',
      'roles': '👑',
      'category': '📁'
    };
    return icons[moduleName] || '📄';
  }

  getCategoryStats(moduleNames) {
    let endpoints = 0;
    let entities = 0;
    let dtos = 0;
    
    moduleNames.forEach(moduleName => {
      const analysis = this.analysis[moduleName];
      if (analysis) {
        endpoints += analysis.endpoints.length;
        entities += analysis.entities.length;
        dtos += analysis.dtos.length;
      }
    });
    
    return { endpoints, entities, dtos };
  }

  capitalize(str) {
    return str.charAt(0).toUpperCase() + str.slice(1);
  }
}

// Run the generator
if (require.main === module) {
  const generator = new SinglePageDocumentationGenerator();
  generator.generate().catch(console.error);
}

module.exports = SinglePageDocumentationGenerator;
