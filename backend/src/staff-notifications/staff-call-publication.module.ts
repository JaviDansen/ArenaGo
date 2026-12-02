import { Module } from "@nestjs/common";
import { NoopStaffCallPublisher, StaffCallPublisher } from "./staff-call-publisher";

/** Único ponto de substituição do adaptador para PARTICIPANTE-02, sem importar módulos Staff. */
@Module({
  providers: [{ provide: StaffCallPublisher, useClass: NoopStaffCallPublisher }],
  exports: [StaffCallPublisher],
})
export class StaffCallPublicationModule {}
