import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module";
import { environment } from "./config/environment";
import { configureTrustedProxy } from "./config/trusted-proxy";

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  configureTrustedProxy(app.getHttpAdapter().getInstance());

  app.setGlobalPrefix("api/v1");
  app.enableShutdownHooks();

  await app.listen(
    environment.PORT,
    process.env.API_BIND_HOST || "127.0.0.1",
  );
}

void bootstrap();
