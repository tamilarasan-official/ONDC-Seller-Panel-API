import { registerAs } from '@nestjs/config';
import { parse as parseDotenv } from 'dotenv';
import * as fs from 'fs';
import * as path from 'path';

/** Snapshot of `.env` on disk (not merged with `process.env`). Namespace: `envFile`. */
export interface EnvFileConfigShape {
  values: Record<string, string>;
  /** `NODE_ENV` from `.env` only, lowercased; undefined if missing. */
  nodeEnv: string | undefined;
}

export const ENV_FILE_NAMESPACE = 'envFile';

export default registerAs(
  ENV_FILE_NAMESPACE,
  (): EnvFileConfigShape => {
    const envPath = path.join(process.cwd(), '.env');
    if (!fs.existsSync(envPath)) {
      return { values: {}, nodeEnv: undefined };
    }
    try {
      const values = parseDotenv(fs.readFileSync(envPath));
      const raw = values.NODE_ENV?.trim();
      return {
        values,
        nodeEnv: raw ? raw.toLowerCase() : undefined,
      };
    } catch {
      return { values: {}, nodeEnv: undefined };
    }
  },
);
