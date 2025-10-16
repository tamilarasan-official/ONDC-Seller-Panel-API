#!/usr/bin/env node

const fs = require('fs');
const path = require('path');

/**
 * Enhanced Documentation Validator
 * Comprehensive validation of documentation quality, completeness, and enterprise standards
 */

class DocumentationValidator {
  constructor() {
    this.srcPath = path.join(__dirname, '../src');
    this.docsPath = path.join(__dirname, '../docs/modules');
    this.singlePagePath = path.join(__dirname, '../docs/single-page-documentation.html');
    this.indexPath = path.join(__dirname, '../docs/modules/index.html');
    this.issues = [];
    this.stats = {
      total: 0,
      passed: 0,
      failed: 0,
      warnings: 0,
      modules: 0,
      endpoints: 0,
      entities: 0,
      dtos: 0,
      securityFeatures: 0,
      businessRules: 0
    };
    this.moduleAnalysis = {};
    this.qualityMetrics = {
      completeness: 0,
      consistency: 0,
      security: 0,
      businessLogic: 0,
      usability: 0,
      maintainability: 0
    };
  }

  async validate() {
    console.log('🔍 Enhanced Documentation Validation Starting...\n');
    
    try {
      console.log('📋 Phase 1: Structure & Organization');
      await this.validateStructure();
      
      console.log('\n📝 Phase 2: Module Documentation Quality');
      await this.validateModuleDocs();
      
      console.log('\n🌐 Phase 3: Single Page & Navigation');
      await this.validateSinglePageDocs();
      
      console.log('\n📊 Phase 4: Content Analysis & Metrics');
      await this.analyzeContentQuality();
      
      console.log('\n🔐 Phase 5: Security & Business Logic');
      await this.validateSecurityAndBusinessLogic();
      
      console.log('\n📈 Phase 6: Enterprise Standards');
      await this.validateEnterpriseStandards();
      
      console.log('\n📋 Phase 7: Generate Comprehensive Report');
      await this.generateEnhancedReport();
      
      console.log('\n✅ Enhanced Documentation validation complete!');
      this.displaySummary();
      
      if (this.stats.failed > 0) {
        console.log('\n❌ Critical issues found. Please address them before proceeding.');
        process.exit(1);
      } else if (this.stats.warnings > 0) {
        console.log('\n⚠️  Warnings found. Consider addressing them for better quality.');
      } else {
        console.log('\n🎉 Excellent! Documentation meets all enterprise standards.');
      }
      
    } catch (error) {
      console.error('❌ Error validating documentation:', error.message);
      process.exit(1);
    }
  }

  async validateStructure() {
    console.log('📁 Validating documentation structure...');
    
    const requiredDirs = [
      { path: this.docsPath, name: 'modules', critical: true },
      { path: path.join(__dirname, '../docs'), name: 'docs', critical: true },
      { path: this.singlePagePath, name: 'single-page-documentation.html', critical: true },
      { path: this.indexPath, name: 'index.html', critical: true }
    ];

    requiredDirs.forEach(dir => {
      this.stats.total++;
      if (fs.existsSync(dir.path)) {
        this.stats.passed++;
        console.log(`   ✅ ${dir.name} exists`);
      } else {
        if (dir.critical) {
          this.stats.failed++;
          this.issues.push({
            type: 'structure',
            severity: 'error',
            message: `Missing critical file: ${dir.name}`,
            suggestion: 'Run "npm run docs:generate" to create missing files'
          });
          console.log(`   ❌ Missing critical file: ${dir.name}`);
        } else {
          this.stats.warnings++;
          this.issues.push({
            type: 'structure',
            severity: 'warning',
            message: `Missing optional file: ${dir.name}`,
            suggestion: 'Consider creating this file for better organization'
          });
          console.log(`   ⚠️  Missing optional file: ${dir.name}`);
        }
      }
    });

    // Check for proper file organization
    this.validateFileOrganization();
  }

  validateFileOrganization() {
    console.log('📂 Validating file organization...');
    
    // Check if modules directory has proper structure
    if (fs.existsSync(this.docsPath)) {
      const moduleFiles = fs.readdirSync(this.docsPath).filter(f => f.endsWith('.html'));
      this.stats.modules = moduleFiles.length;
      
      this.stats.total++;
      if (moduleFiles.length > 20) {
        this.stats.passed++;
        console.log(`   ✅ Found ${moduleFiles.length} module documentation files`);
      } else {
        this.stats.warnings++;
        console.log(`   ⚠️  Only ${moduleFiles.length} module files found (expected >20)`);
      }
    }
  }

  async validateModuleDocs() {
    console.log('📝 Validating module documentation...');
    
    // Get all modules from src
    const modules = fs.readdirSync(this.srcPath, { withFileTypes: true })
      .filter(entry => entry.isDirectory() && !['config', 'shared', 'templates', 'migrations'].includes(entry.name))
      .map(entry => entry.name);

    modules.forEach(moduleName => {
      this.stats.total++;
      const docPath = path.join(this.docsPath, `${moduleName}.html`);
      
      if (fs.existsSync(docPath)) {
        this.validateModuleDoc(moduleName, docPath);
      } else {
        this.stats.failed++;
        this.issues.push({
          type: 'missing_doc',
          severity: 'error',
          message: `Missing documentation for module: ${moduleName}`,
          suggestion: 'Run "npm run docs:analyze" to generate missing documentation'
        });
        console.log(`   ❌ Missing documentation: ${moduleName}.html`);
      }
    });
  }

  validateModuleDoc(moduleName, docPath) {
    const content = fs.readFileSync(docPath, 'utf8');
    
    // Store module analysis for later use
    this.moduleAnalysis[moduleName] = {
      size: content.length,
      lines: content.split('\n').length,
      sections: this.extractSections(content),
      endpoints: this.extractEndpointCount(content),
      entities: this.extractEntityCount(content),
      securityFeatures: this.extractSecurityFeatures(content),
      businessRules: this.extractBusinessRules(content)
    };

    // Enhanced validation checks
    const checks = [
      // Critical Structure Checks
      {
        name: 'HTML Structure',
        check: content.includes('<!DOCTYPE html>') && content.includes('</html>'),
        severity: 'error',
        weight: 10
      },
      {
        name: 'Page Title',
        check: content.includes('<title>') && content.includes('Valar'),
        severity: 'error',
        weight: 8
      },
      
      // Core Content Sections
      {
        name: 'Overview Section',
        check: content.includes('id="overview"') || content.includes('Overview'),
        severity: 'error',
        weight: 10
      },
      {
        name: 'Key Features Section',
        check: content.includes('Key Features') || content.includes('key-features'),
        severity: 'error',
        weight: 9
      },
      {
        name: 'Architecture Section',
        check: content.includes('Architecture') || content.includes('architecture'),
        severity: 'warning',
        weight: 7
      },
      
      // API Documentation
      {
        name: 'API Endpoints Section',
        check: content.includes('api-endpoints') || content.includes('API Endpoints'),
        severity: 'warning', // Some modules might not have endpoints
        weight: 6
      },
      
      // Security & Business Logic
      {
        name: 'Security Features Section',
        check: content.includes('security-features') || content.includes('Security Features'),
        severity: 'warning',
        weight: 8
      },
      {
        name: 'Business Rules Section',
        check: content.includes('business-rules') || content.includes('Business Rules'),
        severity: 'warning',
        weight: 7
      },
      
      // Quality Indicators
      {
        name: 'Data Validation Section',
        check: content.includes('data-validation') || content.includes('Data Validation'),
        severity: 'warning',
        weight: 6
      },
      {
        name: 'Usage Examples Section',
        check: content.includes('usage-examples') || content.includes('Usage Examples'),
        severity: 'warning',
        weight: 5
      },
      
      // Professional Standards
      {
        name: 'Professional Styling',
        check: content.includes('class="') && content.includes('style'),
        severity: 'warning',
        weight: 4
      },
      {
        name: 'Comprehensive Content',
        check: content.split('\n').length > 200,
        severity: 'warning',
        weight: 5
      }
    ];

    let moduleScore = 0;
    let maxScore = 0;

    checks.forEach(check => {
      this.stats.total++;
      maxScore += check.weight;
      
      if (check.check) {
        this.stats.passed++;
        moduleScore += check.weight;
        console.log(`   ✅ ${moduleName}: ${check.name} (${check.weight}pts)`);
      } else {
        if (check.severity === 'error') {
          this.stats.failed++;
        } else {
          this.stats.warnings++;
        }
        
        this.issues.push({
          type: 'doc_quality',
          severity: check.severity,
          message: `${moduleName}: Missing ${check.name}`,
          suggestion: 'Update documentation template or regenerate',
          weight: check.weight
        });
        
        console.log(`   ${check.severity === 'error' ? '❌' : '⚠️'} ${moduleName}: Missing ${check.name} (${check.weight}pts)`);
      }
    });

    // Store module score
    this.moduleAnalysis[moduleName].score = moduleScore;
    this.moduleAnalysis[moduleName].maxScore = maxScore;
    this.moduleAnalysis[moduleName].qualityPercentage = Math.round((moduleScore / maxScore) * 100);
  }

  extractSections(content) {
    const sections = [];
    const sectionRegex = /<h2[^>]*>([^<]+)<\/h2>/g;
    let match;
    while ((match = sectionRegex.exec(content)) !== null) {
      sections.push(match[1].trim());
    }
    return sections;
  }

  extractEndpointCount(content) {
    const endpointMatches = content.match(/<span class="method/g) || [];
    return endpointMatches.length;
  }

  extractEntityCount(content) {
    const entityMatches = content.match(/<h4[^>]*>[^<]*Entity[^<]*<\/h4>/g) || [];
    return entityMatches.length;
  }

  extractSecurityFeatures(content) {
    const securityMatches = content.match(/security|authentication|authorization|validation|encryption/gi) || [];
    return securityMatches.length;
  }

  extractBusinessRules(content) {
    const businessMatches = content.match(/business|rule|workflow|process|logic/gi) || [];
    return businessMatches.length;
  }

  async validateSinglePageDocs() {
    console.log('🌐 Validating single-page documentation...');
    
    this.stats.total++;
    if (fs.existsSync(this.singlePagePath)) {
      const content = fs.readFileSync(this.singlePagePath, 'utf8');
      
      const htmlChecks = [
        {
          name: 'HTML Structure',
          check: content.includes('<!DOCTYPE html>') && content.includes('</html>'),
          severity: 'error',
          weight: 10
        },
        {
          name: 'Valar Branding',
          check: content.includes('Valar Seller Management Platform API'),
          severity: 'error',
          weight: 8
        },
        {
          name: 'Sidebar Navigation',
          check: content.includes('sidebar') || content.includes('nav'),
          severity: 'error',
          weight: 9
        },
        {
          name: 'Module Links',
          check: content.includes('modules/') || content.includes('View Complete Module Documentation'),
          severity: 'error',
          weight: 8
        },
        {
          name: 'Responsive Design',
          check: content.includes('@media') || content.includes('responsive'),
          severity: 'warning',
          weight: 6
        },
        {
          name: 'Interactive Elements',
          check: content.includes('onclick') || content.includes('addEventListener'),
          severity: 'warning',
          weight: 5
        },
        {
          name: 'Search Functionality',
          check: content.includes('search') || content.includes('filter'),
          severity: 'warning',
          weight: 4
        },
        {
          name: 'Professional Styling',
          check: content.includes('class=') && content.includes('style'),
          severity: 'warning',
          weight: 3
        }
      ];

      htmlChecks.forEach(check => {
        this.stats.total++;
        if (check.check) {
          this.stats.passed++;
          console.log(`   ✅ Single Page: ${check.name} (${check.weight}pts)`);
        } else {
          if (check.severity === 'error') {
            this.stats.failed++;
          } else {
            this.stats.warnings++;
          }
          
          this.issues.push({
            type: 'single_page_quality',
            severity: check.severity,
            message: `Single page documentation: Missing ${check.name}`,
            suggestion: 'Update single-page documentation template',
            weight: check.weight
          });
          
          console.log(`   ${check.severity === 'error' ? '❌' : '⚠️'} Single Page: Missing ${check.name} (${check.weight}pts)`);
        }
      });
      
    } else {
      this.stats.failed++;
      this.issues.push({
        type: 'missing_single_page',
        severity: 'error',
        message: 'Missing single-page documentation file',
        suggestion: 'Run "npm run docs:single-page" to generate single-page documentation'
      });
      console.log('   ❌ Missing single-page documentation file');
    }

    // Validate index page
    this.validateIndexPage();
  }

  validateIndexPage() {
    console.log('📋 Validating module index page...');
    
    this.stats.total++;
    if (fs.existsSync(this.indexPath)) {
      const content = fs.readFileSync(this.indexPath, 'utf8');
      
      const indexChecks = [
        {
          name: 'Module Grid Layout',
          check: content.includes('module-card') || content.includes('grid'),
          severity: 'warning',
          weight: 5
        },
        {
          name: 'Module Links',
          check: (content.match(/\.html/g) || []).length > 20,
          severity: 'warning',
          weight: 6
        },
        {
          name: 'Professional Design',
          check: content.includes('Valar') && content.includes('class='),
          severity: 'warning',
          weight: 4
        }
      ];

      indexChecks.forEach(check => {
        this.stats.total++;
        if (check.check) {
          this.stats.passed++;
          console.log(`   ✅ Index: ${check.name} (${check.weight}pts)`);
        } else {
          this.stats.warnings++;
          this.issues.push({
            type: 'index_quality',
            severity: check.severity,
            message: `Index page: Missing ${check.name}`,
            suggestion: 'Update index page template',
            weight: check.weight
          });
          console.log(`   ⚠️  Index: Missing ${check.name} (${check.weight}pts)`);
        }
      });
      
    } else {
      this.stats.warnings++;
      console.log('   ⚠️  Missing module index page');
    }
  }

  async analyzeContentQuality() {
    console.log('📊 Analyzing content quality and metrics...');
    
    // Calculate overall statistics
    const totalEndpoints = Object.values(this.moduleAnalysis).reduce((sum, module) => sum + module.endpoints, 0);
    const totalEntities = Object.values(this.moduleAnalysis).reduce((sum, module) => sum + module.entities, 0);
    const totalSecurityFeatures = Object.values(this.moduleAnalysis).reduce((sum, module) => sum + module.securityFeatures, 0);
    const totalBusinessRules = Object.values(this.moduleAnalysis).reduce((sum, module) => sum + module.businessRules, 0);
    
    this.stats.endpoints = totalEndpoints;
    this.stats.entities = totalEntities;
    this.stats.securityFeatures = totalSecurityFeatures;
    this.stats.businessRules = totalBusinessRules;

    // Calculate quality metrics
    this.calculateQualityMetrics();
    
    console.log(`   📈 Total Endpoints: ${totalEndpoints}`);
    console.log(`   📈 Total Entities: ${totalEntities}`);
    console.log(`   📈 Security Features: ${totalSecurityFeatures}`);
    console.log(`   📈 Business Rules: ${totalBusinessRules}`);
  }

  calculateQualityMetrics() {
    const modules = Object.keys(this.moduleAnalysis);
    const totalModules = modules.length;
    
    if (totalModules === 0) return;
    
    // Completeness: How many modules have comprehensive documentation
    const completeModules = modules.filter(name => 
      this.moduleAnalysis[name].qualityPercentage >= 80
    ).length;
    this.qualityMetrics.completeness = Math.round((completeModules / totalModules) * 100);
    
    // Consistency: How consistent are the documentation standards
    const avgQuality = modules.reduce((sum, name) => 
      sum + this.moduleAnalysis[name].qualityPercentage, 0
    ) / totalModules;
    this.qualityMetrics.consistency = Math.round(avgQuality);
    
    // Security: How well security is documented
    const securityModules = modules.filter(name => 
      this.moduleAnalysis[name].securityFeatures > 0
    ).length;
    this.qualityMetrics.security = Math.round((securityModules / totalModules) * 100);
    
    // Business Logic: How well business rules are documented
    const businessModules = modules.filter(name => 
      this.moduleAnalysis[name].businessRules > 0
    ).length;
    this.qualityMetrics.businessLogic = Math.round((businessModules / totalModules) * 100);
    
    // Usability: How user-friendly the documentation is
    const userFriendlyModules = modules.filter(name => {
      const module = this.moduleAnalysis[name];
      return module.lines > 200 && module.sections.length > 5;
    }).length;
    this.qualityMetrics.usability = Math.round((userFriendlyModules / totalModules) * 100);
    
    // Maintainability: How maintainable the documentation structure is
    const maintainableModules = modules.filter(name => 
      this.moduleAnalysis[name].sections.length >= 8
    ).length;
    this.qualityMetrics.maintainability = Math.round((maintainableModules / totalModules) * 100);
  }

  async validateSecurityAndBusinessLogic() {
    console.log('🔐 Validating security and business logic documentation...');
    
    const modules = Object.keys(this.moduleAnalysis);
    
    modules.forEach(moduleName => {
      const module = this.moduleAnalysis[moduleName];
      
      // Security validation
      this.stats.total++;
      if (module.securityFeatures > 0) {
        this.stats.passed++;
        console.log(`   ✅ ${moduleName}: Security features documented (${module.securityFeatures} references)`);
      } else {
        this.stats.warnings++;
        console.log(`   ⚠️  ${moduleName}: No security features documented`);
      }
      
      // Business logic validation
      this.stats.total++;
      if (module.businessRules > 0) {
        this.stats.passed++;
        console.log(`   ✅ ${moduleName}: Business rules documented (${module.businessRules} references)`);
      } else {
        this.stats.warnings++;
        console.log(`   ⚠️  ${moduleName}: No business rules documented`);
      }
    });
  }

  async validateEnterpriseStandards() {
    console.log('📈 Validating enterprise standards...');
    
    // Check for enterprise-grade features
    const enterpriseChecks = [
      {
        name: 'Comprehensive Module Coverage',
        check: this.stats.modules >= 25,
        severity: 'warning',
        weight: 8
      },
      {
        name: 'Security Documentation Coverage',
        check: this.qualityMetrics.security >= 70,
        severity: 'warning',
        weight: 9
      },
      {
        name: 'Business Logic Documentation',
        check: this.qualityMetrics.businessLogic >= 70,
        severity: 'warning',
        weight: 8
      },
      {
        name: 'Professional Styling',
        check: this.qualityMetrics.usability >= 80,
        severity: 'warning',
        weight: 6
      },
      {
        name: 'Maintainable Structure',
        check: this.qualityMetrics.maintainability >= 80,
        severity: 'warning',
        weight: 7
      }
    ];

    enterpriseChecks.forEach(check => {
      this.stats.total++;
      if (check.check) {
        this.stats.passed++;
        console.log(`   ✅ Enterprise: ${check.name} (${check.weight}pts)`);
      } else {
        this.stats.warnings++;
        this.issues.push({
          type: 'enterprise_standards',
          severity: check.severity,
          message: `Enterprise standards: ${check.name}`,
          suggestion: 'Improve documentation to meet enterprise standards',
          weight: check.weight
        });
        console.log(`   ⚠️  Enterprise: ${check.name} (${check.weight}pts)`);
      }
    });
  }

  async generateEnhancedReport() {
    console.log('\n📊 Generating comprehensive validation report...');
    
    const report = {
      timestamp: new Date().toISOString(),
      validationVersion: '2.0.0',
      stats: this.stats,
      qualityMetrics: this.qualityMetrics,
      moduleAnalysis: this.moduleAnalysis,
      issues: this.issues,
      summary: this.generateEnhancedSummary(),
      recommendations: this.generateEnhancedRecommendations(),
      topModules: this.getTopModules(),
      improvementAreas: this.getImprovementAreas()
    };

    // Generate consolidated JSON report
    const reportPath = path.join(__dirname, '../docs/validation-report.json');
    fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));
    
    console.log('✅ Validation report saved to docs/validation-report.json');
    
    // Generate HTML report
    await this.generateHtmlReport(report);
  }

  generateEnhancedSummary() {
    const totalIssues = this.issues.length;
    const errors = this.issues.filter(i => i.severity === 'error').length;
    const warnings = this.issues.filter(i => i.severity === 'warning').length;
    
    const overallScore = Math.round(
      (this.qualityMetrics.completeness + 
       this.qualityMetrics.consistency + 
       this.qualityMetrics.security + 
       this.qualityMetrics.businessLogic + 
       this.qualityMetrics.usability + 
       this.qualityMetrics.maintainability) / 6
    );
    
    return {
      totalIssues,
      errors,
      warnings,
      overallScore,
      status: errors > 0 ? 'failed' : warnings > 5 ? 'warning' : 'excellent',
      qualityGrade: this.getQualityGrade(overallScore),
      coverage: {
        modules: `${this.stats.modules} modules documented`,
        endpoints: `${this.stats.endpoints} API endpoints`,
        entities: `${this.stats.entities} database entities`,
        securityFeatures: `${this.stats.securityFeatures} security references`,
        businessRules: `${this.stats.businessRules} business rule references`
      }
    };
  }

  getQualityGrade(score) {
    if (score >= 90) return 'A+ (Excellent)';
    if (score >= 80) return 'A (Very Good)';
    if (score >= 70) return 'B+ (Good)';
    if (score >= 60) return 'B (Satisfactory)';
    if (score >= 50) return 'C (Needs Improvement)';
    return 'D (Poor)';
  }

  getTopModules() {
    return Object.entries(this.moduleAnalysis)
      .sort(([,a], [,b]) => b.qualityPercentage - a.qualityPercentage)
      .slice(0, 5)
      .map(([name, data]) => ({
        name,
        quality: data.qualityPercentage,
        endpoints: data.endpoints,
        entities: data.entities
      }));
  }

  getImprovementAreas() {
    return Object.entries(this.moduleAnalysis)
      .filter(([,data]) => data.qualityPercentage < 70)
      .sort(([,a], [,b]) => a.qualityPercentage - b.qualityPercentage)
      .slice(0, 5)
      .map(([name, data]) => ({
        name,
        quality: data.qualityPercentage,
        issues: this.issues.filter(issue => issue.message.includes(name)).length
      }));
  }

  generateEnhancedRecommendations() {
    const recommendations = [];
    
    // Critical issues
    if (this.stats.failed > 0) {
      recommendations.push({
        priority: 'critical',
        category: 'Structure',
        recommendation: 'Fix all critical structural issues immediately',
        action: 'Run "npm run docs:generate" to regenerate documentation'
      });
    }
    
    // Quality improvements
    if (this.qualityMetrics.completeness < 80) {
      recommendations.push({
        priority: 'high',
        category: 'Quality',
        recommendation: 'Improve documentation completeness',
        action: 'Update module documentation templates to include all required sections'
      });
    }
    
    if (this.qualityMetrics.security < 70) {
      recommendations.push({
        priority: 'high',
        category: 'Security',
        recommendation: 'Enhance security documentation',
        action: 'Add detailed security analysis to all modules'
      });
    }
    
    if (this.qualityMetrics.businessLogic < 70) {
      recommendations.push({
        priority: 'medium',
        category: 'Business Logic',
        recommendation: 'Improve business rules documentation',
        action: 'Add comprehensive business logic documentation to all modules'
      });
    }
    
    // Excellence recommendations
    if (this.stats.failed === 0 && this.stats.warnings < 10) {
      recommendations.push({
        priority: 'low',
        category: 'Excellence',
        recommendation: 'Documentation meets enterprise standards',
        action: 'Consider setting up automated validation in CI/CD pipeline'
      });
    }
    
    return recommendations;
  }

  async generateHtmlReport(report) {
    const htmlReport = `
<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Valar Documentation Validation Report</title>
    <style>
        * { margin: 0; padding: 0; box-sizing: border-box; }
        body { 
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Oxygen, Ubuntu, Cantarell, sans-serif; 
            line-height: 1.6; 
            color: #1a1a1a; 
            background: #ffffff; 
            min-height: 100vh;
        }
        .container { 
            max-width: 1400px; 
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
        .grade { 
            font-size: 4rem; 
            font-weight: bold; 
            margin: 20px 0; 
            text-shadow: 2px 2px 4px rgba(0,0,0,0.1);
        }
        .grade.A { color: #28a745; }
        .grade.B { color: #ffc107; }
        .grade.C { color: #fd7e14; }
        .grade.D { color: #dc3545; }
        .overall-score {
            font-size: 1.5rem;
            color: #007bff;
            font-weight: 600;
            margin: 10px 0;
        }
        .timestamp {
            color: #666666;
            font-size: 0.9rem;
        }
        .metrics { 
            display: grid; 
            grid-template-columns: repeat(auto-fit, minmax(200px, 1fr)); 
            gap: 20px; 
            margin: 30px 0; 
        }
        .metric { 
            background: #ffffff; 
            padding: 25px; 
            border-radius: 15px; 
            text-align: center; 
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            border: 1px solid #e0e0e0;
            transition: transform 0.3s ease;
        }
        .metric:hover {
            transform: translateY(-5px);
        }
        .metric-value { 
            font-size: 2.5rem; 
            font-weight: bold; 
            color: #007bff; 
            margin-bottom: 10px;
        }
        .metric-label {
            font-size: 1rem;
            color: #666666;
            font-weight: 500;
        }
        .quality-metrics {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
            gap: 15px;
            margin: 30px 0;
        }
        .quality-metric {
            background: #f8f9fa;
            padding: 20px;
            border-radius: 12px;
            text-align: center;
            border-left: 4px solid #007bff;
        }
        .quality-metric.excellent { border-left-color: #28a745; }
        .quality-metric.good { border-left-color: #ffc107; }
        .quality-metric.needs-improvement { border-left-color: #fd7e14; }
        .quality-value {
            font-size: 1.8rem;
            font-weight: bold;
            color: #1a1a1a;
            margin-bottom: 5px;
        }
        .quality-label {
            font-size: 0.9rem;
            color: #666666;
        }
        .section {
            background: #ffffff;
            border-radius: 15px;
            padding: 30px;
            margin: 30px 0;
            box-shadow: 0 10px 30px rgba(0,0,0,0.1);
            border: 1px solid #e0e0e0;
        }
        .section h2 {
            color: #1a1a1a;
            margin-bottom: 20px;
            font-size: 1.8rem;
            border-bottom: 2px solid #e0e0e0;
            padding-bottom: 10px;
        }
        .issues { 
            margin: 30px 0; 
        }
        .issue { 
            padding: 20px; 
            margin: 15px 0; 
            border-radius: 10px; 
            border-left: 4px solid;
        }
        .issue.error { 
            background: #f8d7da; 
            border-left-color: #dc3545; 
        }
        .issue.warning { 
            background: #fff3cd; 
            border-left-color: #ffc107; 
        }
        .issue-title {
            font-weight: 600;
            margin-bottom: 8px;
            font-size: 1.1rem;
        }
        .issue-suggestion {
            color: #666666;
            font-style: italic;
        }
        .recommendations { 
            margin: 30px 0; 
        }
        .recommendation { 
            padding: 20px; 
            margin: 15px 0; 
            background: #e7f3ff; 
            border-radius: 10px; 
            border-left: 4px solid #007bff; 
        }
        .recommendation.priority-high {
            background: #ffe7e7;
            border-left-color: #dc3545;
        }
        .recommendation.priority-medium {
            background: #fff3cd;
            border-left-color: #ffc107;
        }
        .recommendation-title {
            font-weight: 600;
            margin-bottom: 8px;
            font-size: 1.1rem;
        }
        .recommendation-action {
            color: #666666;
            font-style: italic;
        }
        .module-grid { 
            display: grid; 
            grid-template-columns: repeat(auto-fit, minmax(280px, 1fr)); 
            gap: 20px; 
            margin: 20px 0; 
        }
        .module-card { 
            background: #ffffff; 
            padding: 20px; 
            border-radius: 12px; 
            box-shadow: 0 5px 15px rgba(0,0,0,0.1);
            border: 1px solid #e0e0e0;
            transition: transform 0.3s ease;
        }
        .module-card:hover {
            transform: translateY(-3px);
        }
        .module-card h4 {
            color: #1a1a1a;
            margin-bottom: 15px;
            font-size: 1.2rem;
        }
        .module-stats {
            display: grid;
            grid-template-columns: 1fr 1fr;
            gap: 10px;
            margin-top: 15px;
        }
        .module-stat {
            text-align: center;
            padding: 10px;
            background: #f8f9fa;
            border-radius: 8px;
        }
        .module-stat-value {
            font-weight: bold;
            color: #007bff;
            font-size: 1.1rem;
        }
        .module-stat-label {
            font-size: 0.8rem;
            color: #666666;
        }
        .status-badge {
            display: inline-block;
            padding: 4px 12px;
            border-radius: 20px;
            font-size: 0.8rem;
            font-weight: 600;
            margin-left: 10px;
        }
        .status-excellent { background: #d4edda; color: #155724; }
        .status-good { background: #fff3cd; color: #856404; }
        .status-warning { background: #f8d7da; color: #721c24; }
        .summary-stats {
            display: grid;
            grid-template-columns: repeat(auto-fit, minmax(150px, 1fr));
            gap: 15px;
            margin: 20px 0;
        }
        .summary-stat {
            text-align: center;
            padding: 15px;
            background: #f8f9fa;
            border-radius: 10px;
        }
        .summary-stat-value {
            font-size: 2rem;
            font-weight: bold;
            color: #007bff;
        }
        .summary-stat-label {
            font-size: 0.9rem;
            color: #666666;
            margin-top: 5px;
        }
        @media (max-width: 768px) {
            .container { padding: 10px; }
            .header h1 { font-size: 2rem; }
            .grade { font-size: 3rem; }
            .metrics { grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); }
            .module-grid { grid-template-columns: 1fr; }
        }
    </style>
</head>
<body>
    <div class="container">
        <div class="header">
            <h1>📊 Documentation Validation Report</h1>
            <p class="subtitle">Valar Seller Management Platform API</p>
            <div class="grade ${report.summary.qualityGrade.split(' ')[0]}">${report.summary.qualityGrade}</div>
            <div class="overall-score">Overall Score: ${report.summary.overallScore}/100</div>
            <p class="timestamp">Generated: ${new Date(report.timestamp).toLocaleString()}</p>
            <span class="status-badge status-${report.summary.status === 'excellent' ? 'excellent' : report.summary.status === 'warning' ? 'warning' : 'good'}">
                ${report.summary.status.toUpperCase()}
            </span>
        </div>

        <div class="section">
            <h2>📈 Validation Summary</h2>
            <div class="summary-stats">
                <div class="summary-stat">
                    <div class="summary-stat-value">${report.stats.total}</div>
                    <div class="summary-stat-label">Total Checks</div>
                </div>
                <div class="summary-stat">
                    <div class="summary-stat-value">${report.stats.passed}</div>
                    <div class="summary-stat-label">Passed</div>
                </div>
                <div class="summary-stat">
                    <div class="summary-stat-value">${report.stats.failed}</div>
                    <div class="summary-stat-label">Failed</div>
                </div>
                <div class="summary-stat">
                    <div class="summary-stat-value">${report.stats.warnings}</div>
                    <div class="summary-stat-label">Warnings</div>
                </div>
            </div>
        </div>

        <div class="section">
            <h2>📊 Coverage Metrics</h2>
            <div class="metrics">
                <div class="metric">
                    <div class="metric-value">${report.stats.modules}</div>
                    <div class="metric-label">Modules Documented</div>
                </div>
                <div class="metric">
                    <div class="metric-value">${report.stats.endpoints}</div>
                    <div class="metric-label">API Endpoints</div>
                </div>
                <div class="metric">
                    <div class="metric-value">${report.stats.entities}</div>
                    <div class="metric-label">Database Entities</div>
                </div>
                <div class="metric">
                    <div class="metric-value">${report.stats.securityFeatures}</div>
                    <div class="metric-label">Security Features</div>
                </div>
                <div class="metric">
                    <div class="metric-value">${report.stats.businessRules}</div>
                    <div class="metric-label">Business Rules</div>
                </div>
            </div>
        </div>

        <div class="section">
            <h2>🎯 Quality Metrics</h2>
            <div class="quality-metrics">
                <div class="quality-metric ${report.qualityMetrics.completeness >= 90 ? 'excellent' : report.qualityMetrics.completeness >= 70 ? 'good' : 'needs-improvement'}">
                    <div class="quality-value">${report.qualityMetrics.completeness}%</div>
                    <div class="quality-label">Completeness</div>
                </div>
                <div class="quality-metric ${report.qualityMetrics.consistency >= 90 ? 'excellent' : report.qualityMetrics.consistency >= 70 ? 'good' : 'needs-improvement'}">
                    <div class="quality-value">${report.qualityMetrics.consistency}%</div>
                    <div class="quality-label">Consistency</div>
                </div>
                <div class="quality-metric ${report.qualityMetrics.security >= 90 ? 'excellent' : report.qualityMetrics.security >= 70 ? 'good' : 'needs-improvement'}">
                    <div class="quality-value">${report.qualityMetrics.security}%</div>
                    <div class="quality-label">Security</div>
                </div>
                <div class="quality-metric ${report.qualityMetrics.businessLogic >= 90 ? 'excellent' : report.qualityMetrics.businessLogic >= 70 ? 'good' : 'needs-improvement'}">
                    <div class="quality-value">${report.qualityMetrics.businessLogic}%</div>
                    <div class="quality-label">Business Logic</div>
                </div>
                <div class="quality-metric ${report.qualityMetrics.usability >= 90 ? 'excellent' : report.qualityMetrics.usability >= 70 ? 'good' : 'needs-improvement'}">
                    <div class="quality-value">${report.qualityMetrics.usability}%</div>
                    <div class="quality-label">Usability</div>
                </div>
                <div class="quality-metric ${report.qualityMetrics.maintainability >= 90 ? 'excellent' : report.qualityMetrics.maintainability >= 70 ? 'good' : 'needs-improvement'}">
                    <div class="quality-value">${report.qualityMetrics.maintainability}%</div>
                    <div class="quality-label">Maintainability</div>
                </div>
            </div>
        </div>

        ${report.issues.length > 0 ? `
        <div class="section issues">
            <h2>📋 Issues Found (${report.issues.length})</h2>
            ${report.issues.slice(0, 15).map(issue => `
                <div class="issue ${issue.severity}">
                    <div class="issue-title">${issue.severity === 'error' ? '❌' : '⚠️'} ${issue.message}</div>
                    <div class="issue-suggestion">💡 ${issue.suggestion}</div>
                </div>
            `).join('')}
            ${report.issues.length > 15 ? `<p style="text-align: center; color: #666666; margin-top: 20px;">... and ${report.issues.length - 15} more issues</p>` : ''}
        </div>
        ` : ''}

        <div class="section recommendations">
            <h2>💡 Recommendations</h2>
            ${report.recommendations.map(rec => `
                <div class="recommendation priority-${rec.priority}">
                    <div class="recommendation-title">${rec.priority.toUpperCase()} - ${rec.category}: ${rec.recommendation}</div>
                    <div class="recommendation-action">Action: ${rec.action}</div>
                </div>
            `).join('')}
        </div>

        <div class="section">
            <h2>🏆 Top Performing Modules</h2>
            <div class="module-grid">
                ${report.topModules.map(module => `
                    <div class="module-card">
                        <h4>${module.name}</h4>
                        <div class="module-stats">
                            <div class="module-stat">
                                <div class="module-stat-value">${module.quality}%</div>
                                <div class="module-stat-label">Quality</div>
                            </div>
                            <div class="module-stat">
                                <div class="module-stat-value">${module.endpoints}</div>
                                <div class="module-stat-label">Endpoints</div>
                            </div>
                            <div class="module-stat">
                                <div class="module-stat-value">${module.entities}</div>
                                <div class="module-stat-label">Entities</div>
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>

        ${report.improvementAreas.length > 0 ? `
        <div class="section">
            <h2>🔧 Modules Needing Improvement</h2>
            <div class="module-grid">
                ${report.improvementAreas.map(module => `
                    <div class="module-card">
                        <h4>${module.name}</h4>
                        <div class="module-stats">
                            <div class="module-stat">
                                <div class="module-stat-value">${module.quality}%</div>
                                <div class="module-stat-label">Quality</div>
                            </div>
                            <div class="module-stat">
                                <div class="module-stat-value">${module.issues}</div>
                                <div class="module-stat-label">Issues</div>
                            </div>
                        </div>
                    </div>
                `).join('')}
            </div>
        </div>
        ` : ''}

        <div class="section">
            <h2>📄 Report Information</h2>
            <div style="background: #f8f9fa; padding: 20px; border-radius: 10px; border-left: 4px solid #007bff;">
                <p><strong>Validation Version:</strong> ${report.validationVersion}</p>
                <p><strong>Total Modules Analyzed:</strong> ${Object.keys(report.moduleAnalysis).length}</p>
                <p><strong>Report Generated:</strong> ${new Date(report.timestamp).toLocaleString()}</p>
                <p><strong>Overall Status:</strong> ${report.summary.status.charAt(0).toUpperCase() + report.summary.status.slice(1)}</p>
                <p><strong>Quality Grade:</strong> ${report.summary.qualityGrade}</p>
            </div>
        </div>
    </div>

    <script>
        // Add some interactivity
        document.addEventListener('DOMContentLoaded', function() {
            // Animate metrics on load
            const metrics = document.querySelectorAll('.metric-value, .quality-value');
            metrics.forEach(metric => {
                const finalValue = metric.textContent;
                const numericValue = parseInt(finalValue);
                if (!isNaN(numericValue)) {
                    metric.textContent = '0';
                    let current = 0;
                    const increment = numericValue / 50;
                    const timer = setInterval(() => {
                        current += increment;
                        if (current >= numericValue) {
                            metric.textContent = finalValue;
                            clearInterval(timer);
                        } else {
                            metric.textContent = Math.floor(current);
                        }
                    }, 30);
                }
            });
        });
    </script>
</body>
</html>`;

    const htmlReportPath = path.join(__dirname, '../docs/validation-report.html');
    fs.writeFileSync(htmlReportPath, htmlReport);
    console.log('✅ HTML validation report saved to docs/validation-report.html');
  }

  displaySummary() {
    console.log('\n📊 VALIDATION SUMMARY');
    console.log('═'.repeat(50));
    console.log(`📈 Total Checks: ${this.stats.total}`);
    console.log(`✅ Passed: ${this.stats.passed}`);
    console.log(`❌ Failed: ${this.stats.failed}`);
    console.log(`⚠️  Warnings: ${this.stats.warnings}`);
    console.log('');
    console.log('📊 QUALITY METRICS');
    console.log('═'.repeat(50));
    console.log(`📝 Completeness: ${this.qualityMetrics.completeness}%`);
    console.log(`🎯 Consistency: ${this.qualityMetrics.consistency}%`);
    console.log(`🔐 Security: ${this.qualityMetrics.security}%`);
    console.log(`💼 Business Logic: ${this.qualityMetrics.businessLogic}%`);
    console.log(`👥 Usability: ${this.qualityMetrics.usability}%`);
    console.log(`🔧 Maintainability: ${this.qualityMetrics.maintainability}%`);
    console.log('');
    console.log('📋 COVERAGE');
    console.log('═'.repeat(50));
    console.log(`📦 Modules: ${this.stats.modules}`);
    console.log(`🌐 Endpoints: ${this.stats.endpoints}`);
    console.log(`🗄️  Entities: ${this.stats.entities}`);
    console.log(`🔐 Security Features: ${this.stats.securityFeatures}`);
    console.log(`📋 Business Rules: ${this.stats.businessRules}`);
  }

  generateSummary() {
    const totalIssues = this.issues.length;
    const errors = this.issues.filter(i => i.severity === 'error').length;
    const warnings = this.issues.filter(i => i.severity === 'warning').length;
    
    return {
      totalIssues,
      errors,
      warnings,
      status: errors > 0 ? 'failed' : warnings > 0 ? 'warning' : 'passed',
      recommendations: this.generateRecommendations()
    };
  }

  generateRecommendations() {
    const recommendations = [];
    
    if (this.stats.failed > 0) {
      recommendations.push('Fix all critical errors before proceeding');
      recommendations.push('Run "npm run docs:generate" to regenerate documentation');
    }
    
    if (this.stats.warnings > 0) {
      recommendations.push('Address warnings to improve documentation quality');
      recommendations.push('Consider adding missing sections to documentation templates');
    }
    
    if (this.stats.failed === 0 && this.stats.warnings === 0) {
      recommendations.push('Documentation is in excellent condition');
      recommendations.push('Consider setting up automated validation in CI/CD pipeline');
    }
    
    return recommendations;
  }
}

// Run the validator
if (require.main === module) {
  const validator = new DocumentationValidator();
  validator.validate().catch(console.error);
}

module.exports = DocumentationValidator;
