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
    private readonly auditLogRepository: Repository<AuditLog>,
  ) {}

  async findAll(user?: any) {
    const where: any = {};

    if (
      user &&
      user.roles &&
      user.store_ids &&
      user.roles.some((r) => r === 3 || r === 4)
    ) {
      where.store = { id: In(user.store_ids) };
      where.status = In(['pending', 'created']);
    }

    const logs = await this.auditLogRepository.find({
      where,
      loadRelationIds: true,
    });

    if (!logs) {
      return new ResponseDto(false, 'No logs found', 404);
    }

    return new ResponseDto(
      true,
      'Audit logs retrieved successfully',
      200,
      logs,
    );
  }

  async update(
    id: number,
    updateAuditLogDto: UpdateAuditLogDto,
  ): Promise<ResponseDto<AuditLog>> {

    const auditLog = await this.auditLogRepository.findOne({
      where: { id },
    });

    if (!auditLog) {
      return new ResponseDto(false, 'Audit log not found', 404);
    }

    auditLog.is_read = updateAuditLogDto.is_read ?? false;
    await this.auditLogRepository.save(auditLog);
    log(`Audit log with ID ${id} updated successfully`);
    
    return new ResponseDto(
      true,
      'Audit log updated successfully',
      200,
      auditLog,
    );
  }

}
