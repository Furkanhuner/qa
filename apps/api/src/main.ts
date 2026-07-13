// These two side-effect imports MUST come first: packages/shared is consumed
// as pure TS source (never built — see ai-test-platform-plan.md Section 2.1).
// tsconfig-paths lets Node resolve the "@qratix/shared" alias to the real
// source file (bypassing the workspace package's "main" field), and
// ts-node's require hook lets Node execute that .ts file on the fly.
import 'ts-node/register/transpile-only';
import 'tsconfig-paths/register';

import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors({
    origin: process.env.WEB_ORIGIN ?? 'http://localhost:3000',
  });

  const port = process.env.PORT ?? 3001;
  await app.listen(port);
}
bootstrap().catch((error: unknown) => {
  // Section 0.3 "fail fast": a bad env (e.g. missing SUPABASE_URL) throws
  // from ConfigModule's `validate` during NestFactory.create(); surface a
  // readable message and a non-zero exit code instead of an unhandled
  // rejection.
  // eslint-disable-next-line no-console
  console.error('Failed to start API:', error instanceof Error ? error.message : error);
  process.exit(1);
});
