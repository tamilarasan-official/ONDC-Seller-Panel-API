import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AppVersionConfig } from './entities/app-version-config.entity';

export interface VersionComplianceResult {
  isCompliant: boolean;
  requiresUpdate: boolean;
  config: AppVersionConfig | null;
}

@Injectable()
export class AppVersionService {
  constructor(
    @InjectRepository(AppVersionConfig)
    private readonly versionConfigRepository: Repository<AppVersionConfig>,
  ) {}

  /**
   * Get minimum version configuration for a platform
   */
  async getMinimumVersion(
    platform: 'android' | 'ios',
  ): Promise<AppVersionConfig | null> {
    return this.versionConfigRepository.findOne({
      where: { platform, is_active: true },
    });
  }

  /**
   * Check if app version meets minimum requirements
   */
  async checkVersionCompliance(
    platform: string,
    appVersion: string,
    versionCode: number,
  ): Promise<VersionComplianceResult> {
    const config = await this.getMinimumVersion(platform as 'android' | 'ios');

    // No config = no enforcement (backward compatible)
    if (!config) {
      return { isCompliant: true, requiresUpdate: false, config: null };
    }

    // Compare versions
    const versionCompliant =
      this.compareVersions(appVersion, config.minimum_version) >= 0;
    const codeCompliant = versionCode >= config.minimum_version_code;
    const isCompliant = versionCompliant && codeCompliant;

    return {
      isCompliant,
      // `force_update` should only matter when the app is NOT compliant.
      // If version_code/version is compliant, we should allow the request
      // even if force_update is set to true.
      requiresUpdate: !isCompliant && config.force_update,
      config,
    };
  }

  /**
   * Compare two semantic versions
   * Returns: -1 if v1 < v2, 0 if v1 === v2, 1 if v1 > v2
   */
  compareVersions(version1: string, version2: string): number {
    const v1 = this.parseVersion(version1);
    const v2 = this.parseVersion(version2);

    if (v1.major !== v2.major) {
      return v1.major - v2.major;
    }
    if (v1.minor !== v2.minor) {
      return v1.minor - v2.minor;
    }
    return v1.patch - v2.patch;
  }

  /**
   * Parse semantic version string into parts
   */
  private parseVersion(version: string): {
    major: number;
    minor: number;
    patch: number;
  } {
    const parts = version.split('.').map((part) => parseInt(part, 10) || 0);
    return {
      major: parts[0] || 0,
      minor: parts[1] || 0,
      patch: parts[2] || 0,
    };
  }

  /**
   * Get all active version configs (for admin use)
   */
  async getAllActiveConfigs(): Promise<AppVersionConfig[]> {
    return this.versionConfigRepository.find({
      where: { is_active: true },
    });
  }
}


