import { Injectable } from '@nestjs/common';
import { CreateAuditLogDto } from './dto/create-audit-log.dto';
import { UpdateAuditLogDto } from './dto/update-audit-log.dto';
import { InjectRepository } from '@nestjs/typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { In, Repository } from 'typeorm';
import { log } from 'console';
import { ResponseDto } from 'src/shared/response.dto';

@Injectable()
export class AuditLogsService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly auditLogRepository: Repository<AuditLog>
  ){

  }

  async findAll(store_id?: number) {
    const logs = await this.auditLogRepository.find({
      where: store_id ? { store: { id: store_id }, status: In(['pending', 'created']) } : {},
      loadRelationIds: true
    });

    if(!logs) {
      return new ResponseDto(false, 'No logs found', 404);
    }

    return new ResponseDto(true, 'Audit logs retrieved successfully', 200, logs);
  }

  
}
