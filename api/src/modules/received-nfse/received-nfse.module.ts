import { Module } from '@nestjs/common';
import { CompanyModule } from '@/modules/company/company.module';
import { ReceivedNfseService } from './application/received-nfse.service';
import { IReceivedNfseRepository } from './domain/received-nfse.repository';
import { ReceivedNfseController } from './http/received-nfse.controller';
import { TypeOrmReceivedNfseRepository } from './infra/typeorm-received-nfse.repository';

/** NFS-e other people issued to a company, read from the portal feed portal-sync stores (read only). */
@Module({
  imports: [CompanyModule],
  controllers: [ReceivedNfseController],
  providers: [
    {
      provide: IReceivedNfseRepository,
      useClass: TypeOrmReceivedNfseRepository,
    },
    ReceivedNfseService,
  ],
})
export class ReceivedNfseModule {}
