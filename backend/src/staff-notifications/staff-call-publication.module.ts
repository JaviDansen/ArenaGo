import { Module } from "@nestjs/common";
import { PushNotificationsModule } from "../push-notifications/push-notifications.module";

/** Porta preservada; reexporta a instância única do provider de notificações. */
@Module({ imports: [PushNotificationsModule], exports: [PushNotificationsModule] })
export class StaffCallPublicationModule {}
