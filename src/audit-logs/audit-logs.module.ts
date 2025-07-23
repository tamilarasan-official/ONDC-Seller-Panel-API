import { Module } from '@nestjs/common';
import { AuditLogsService } from './audit-logs.service';
import { AuditLogsController } from './audit-logs.controller';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from './entities/audit-log.entity';
import { AuditLogSubscriber } from './audit-log.subscriber';
import { Store } from 'src/stores/entities/store.entity';

@Module({
  imports: [TypeOrmModule.forFeature([AuditLog, Store])],
  controllers: [AuditLogsController],
  providers: [
    AuditLogsService,
    AuditLogSubscriber
  ],
  exports: [AuditLogsService]
})
export class AuditLogsModule {}
