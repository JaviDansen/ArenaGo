import { Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { DatabaseModule } from "../database/database.module";
import { ExpoPushTransport } from "../push-notifications/expo-push.transport";
import { loadPushConfig, PUSH_CONFIG, type PushConfig } from "../push-notifications/push-config";
import { PushStaffCallPublisher } from "../push-notifications/push-call-publisher";
import { PushDispatcher } from "../push-notifications/push-dispatcher";
import { PushInstallationsService } from "../push-notifications/push-installations.service";
import { PushReceiptTracker } from "../push-notifications/push-receipts";
import { NoopStaffCallPublisher, StaffCallPublisher } from "./staff-call-publisher";

/** Encerra timers do transporte real; com `none` não há nada a encerrar. */
@Injectable()
class PushPublicationLifecycle implements OnApplicationShutdown {
  constructor(@Inject(StaffCallPublisher) private readonly publisher: StaffCallPublisher) {}
  onApplicationShutdown(): void {
    if (this.publisher instanceof PushStaffCallPublisher) this.publisher.shutdown();
  }
}

/**
 * Único ponto de substituição do adaptador para PARTICIPANTE-02, sem importar módulos Staff.
 * `PUSH_PROVIDER=none` (padrão) mantém o publicador no-op; `expo` liga o adaptador real.
 */
@Module({
  imports: [DatabaseModule],
  providers: [
    { provide: PUSH_CONFIG, useFactory: () => loadPushConfig() },
    NoopStaffCallPublisher,
    PushInstallationsService,
    {
      provide: StaffCallPublisher,
      inject: [PUSH_CONFIG, NoopStaffCallPublisher, PushInstallationsService],
      useFactory: (config: PushConfig, noop: NoopStaffCallPublisher, installations: PushInstallationsService) => {
        if (config.provider !== "expo" || !config.expoAccessToken) return noop;
        const transport = new ExpoPushTransport(config.expoAccessToken, config.timeoutMs);
        const receipts = new PushReceiptTracker(transport, installations, { delayMs: config.receiptDelayMs,
          maxAgeMs: config.receiptMaxAgeMs, limit: config.receiptLimit, intervalMs: config.receiptIntervalMs });
        receipts.start();
        return new PushStaffCallPublisher(new PushDispatcher(transport, installations, receipts, config), receipts);
      },
    },
    PushPublicationLifecycle,
  ],
  exports: [StaffCallPublisher],
})
export class StaffCallPublicationModule {}
