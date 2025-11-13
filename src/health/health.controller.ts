import { Controller, Get } from '@nestjs/common';
import { HealthService } from './health.service';
import { ResponseDto } from 'src/shared/response.dto';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  @Get('memory')
  getMem() {
    const m = process.memoryUsage();
    return {
      rssMB: (m.rss / 1048576).toFixed(1),
      heapUsedMB: (m.heapUsed / 1048576).toFixed(1),
      heapTotalMB: (m.heapTotal / 1048576).toFixed(1),
      extMB: (m.external / 1048576).toFixed(1)
    };
  }

  @Get('db')
  async dbHealth() {
    const result = await this.healthService.checkDatabase();

    return new ResponseDto(true, 'Database connection healthy', 200, result);
  }
}

