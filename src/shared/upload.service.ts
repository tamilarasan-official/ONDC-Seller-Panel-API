import { Injectable, BadRequestException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import * as multer from 'multer';
import { v4 as uuidv4 } from 'uuid';

@Injectable()
export class UploadService {
  private readonly baseUploadPath = 'uploads';

  constructor() {
    this.ensureUploadPath();
  }

  private ensureUploadPath() {
    if (!fs.existsSync(this.baseUploadPath)) {
      fs.mkdirSync(this.baseUploadPath, { recursive: true });
    }
  }

  getMulterOptions(folder: string) {
    return {
      storage: multer.diskStorage({
        destination: (req, file, cb) => {
          const uploadPath = path.join(this.baseUploadPath, folder);
          if (!fs.existsSync(uploadPath)) {
            fs.mkdirSync(uploadPath, { recursive: true });
          }
          cb(null, uploadPath);
        },
        filename: (req, file, cb) => {
          const fileExt = path.extname(file.originalname);
          const fileName = `${uuidv4()}${fileExt}`;
          cb(null, fileName);
          
        },
      }),
    };
  }

  getFilePath(folder: string, fileName: string): string {
    return path.join(this.baseUploadPath, folder, fileName);
  }
}
