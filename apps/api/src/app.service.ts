import { Injectable } from '@nestjs/common';
import { LocaleSchema, SHARED_VERSION } from '@qratix/shared';

@Injectable()
export class AppService {
  getHello(): string {
    const defaultLocale = LocaleSchema.parse('en');
    return `QratixTest API is running (shared v${SHARED_VERSION}, locale: ${defaultLocale})`;
  }
}
