import { Controller, Get } from '@nestjs/common';
import { AppService } from './app.service';

@Controller()
export class AppController {
  constructor(private readonly appService: AppService) { }

  @Get()
  getHello(): string {
    return this.appService.getHello();
  }

  @Get('health/memory')
  getMem() {
    const m = process.memoryUsage();
    return {
      rssMB: (m.rss / 1048576).toFixed(1),
      heapUsedMB: (m.heapUsed / 1048576).toFixed(1),
      heapTotalMB: (m.heapTotal / 1048576).toFixed(1),
      extMB: (m.external / 1048576).toFixed(1)
    };
  }
}
