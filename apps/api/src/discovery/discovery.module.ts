import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';
import { TaxonomyController } from './taxonomy.controller';
import { MediaController } from './media.controller';
import { StudioModule } from '../studio/studio.controller';
import { PublicRateController } from '../rates/public-rate.controller';
import { PublicRateService } from '../rates/public-rate.service';
import { PublicReferenceRateController } from '../rates/public-reference-rate.controller';
import { ReferenceRateService } from '../rates/reference-rate.service';
import { PublicKnowledgeController } from './public-knowledge.controller';
import { PublicKnowledgeService } from './public-knowledge.service';

@Module({
  imports: [DatabaseModule, StudioModule],
  controllers: [
    DiscoveryController,
    TaxonomyController,
    MediaController,
    PublicRateController,
    PublicReferenceRateController,
    PublicKnowledgeController,
  ],
  providers: [
    DiscoveryService,
    PublicRateService,
    PublicKnowledgeService,
    ReferenceRateService,
  ],
  exports: [DiscoveryService],
})
export class DiscoveryModule {}
