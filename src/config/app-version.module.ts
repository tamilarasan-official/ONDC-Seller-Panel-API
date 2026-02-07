import { Module, Global } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AppVersionConfig } from './entities/app-version-config.entity';
import { AppVersionService } from './app-version.service';

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AppVersionConfig])],
  providers: [AppVersionService],
  exports: [AppVersionService, TypeOrmModule],
})
export class AppVersionModule { }

