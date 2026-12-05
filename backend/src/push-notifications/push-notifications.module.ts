import { type DynamicModule, Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../database/database.module";
import { loadPushConfig, type PushConfig } from "./push-config";
import { PushInstallationsController } from "./push-installations.controller";
import { PushInstallationsService } from "./push-installations.service";

/**
 * Registro e desvinculação de instalações (§8.1). As rotas só existem com transporte configurado
 * (`PUSH_PROVIDER=expo`), que também pressupõe a migration de `push_installations` aplicada. Com o padrão
 * `none`, nenhuma rota nova é exposta e nada novo toca o banco; o app trata 404 como push indisponível.
 */
@Module({})
export class PushNotificationsModule {
  static forConfig(config: PushConfig = loadPushConfig()): DynamicModule {
    if (config.provider !== "expo") return { module: PushNotificationsModule };
    return {
      module: PushNotificationsModule,
      imports: [DatabaseModule, AuthModule],
      controllers: [PushInstallationsController],
      providers: [PushInstallationsService],
    };
  }
}
