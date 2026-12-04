import { Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { DatabaseModule } from "../database/database.module";
import { loadPushConfig, type PushConfig } from "./push-config";
import { PushInstallationsController } from "./push-installations.controller";
import { PushInstallationsService } from "./push-installations.service";
import { NoopStaffCallPublisher, StaffCallPublisher } from "../staff-notifications/staff-call-publisher";
import { ExpoPushTransport } from "./expo-push.transport";
import { PUSH_CONFIG } from "./push-config";
import { PushStaffCallPublisher } from "./push-call-publisher";
import { PushDispatcher } from "./push-dispatcher";
import { PushReceiptTracker } from "./push-receipts";

@Injectable()
class PushLifecycle implements OnApplicationShutdown {
  constructor(@Inject(StaffCallPublisher) private readonly publisher: StaffCallPublisher) {}
  onApplicationShutdown(): void { if (this.publisher instanceof PushStaffCallPublisher) this.publisher.shutdown(); }
}

/** Composição única; nenhum transporte remoto ou timer com o padrão none. */
@Module({
  imports: [DatabaseModule, AuthModule], controllers: [PushInstallationsController],
  providers: [PushInstallationsService, NoopStaffCallPublisher, PushLifecycle,
    { provide: PUSH_CONFIG, useFactory: () => loadPushConfig() },
    { provide: StaffCallPublisher, inject: [PUSH_CONFIG, NoopStaffCallPublisher, PushInstallationsService],
      useFactory: (config: PushConfig, noop: NoopStaffCallPublisher, installations: PushInstallationsService) => {
        if (config.provider === "none" || !config.expoAccessToken) return noop;
        const transport = new ExpoPushTransport(config.expoAccessToken, config.timeoutMs);
        const receipts = new PushReceiptTracker(transport, installations, { delayMs: config.receiptDelayMs,
          maxAgeMs: config.receiptMaxAgeMs, limit: config.receiptLimit, intervalMs: config.receiptIntervalMs });
        receipts.start();
        return new PushStaffCallPublisher(new PushDispatcher(transport, installations, receipts, config), receipts);
      } },
  ], exports: [StaffCallPublisher],
})
export class PushNotificationsModule {}
