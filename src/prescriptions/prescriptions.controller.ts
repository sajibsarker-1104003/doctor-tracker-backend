import { Body, Controller, Delete, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ApiCommonErrors } from '../common/decorators/api-common-errors.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { CreatePrescriptionDto } from './dto/create-prescription.dto.js';
import { PrescriptionsService } from './prescriptions.service.js';

@ApiTags('Prescriptions')
@ApiBearerAuth()
@ApiCommonErrors()
@Controller()
export class PrescriptionsController {
  constructor(private readonly prescriptions: PrescriptionsService) {}

  @Get('patients/:patientId/prescriptions')
  @ApiOperation({ summary: "A patient's prescriptions, newest first" })
  list(@Param('patientId', ParseObjectIdPipe) patientId: string) {
    return this.prescriptions.listForPatient(patientId);
  }

  @Post('patients/:patientId/prescriptions')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Write a prescription for a patient (ADMIN)' })
  create(@Param('patientId', ParseObjectIdPipe) patientId: string, @Body() dto: CreatePrescriptionDto) {
    return this.prescriptions.create(patientId, dto);
  }

  @Get('prescriptions/:id')
  @ApiOperation({ summary: 'One prescription with patient and doctor (for printing)' })
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.prescriptions.findOne(id);
  }

  @Delete('prescriptions/:id')
  @Roles(Role.ADMIN)
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a prescription (ADMIN)' })
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    await this.prescriptions.remove(id);
  }
}
