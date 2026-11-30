import { Body, Controller, Delete, Get, Header, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import {
  ApiBearerAuth, ApiNoContentResponse, ApiOkResponse, ApiOperation, ApiTags,
} from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ApiCommonErrors } from '../common/decorators/api-common-errors.decorator.js';
import { ApiPaginatedResponse } from '../common/decorators/api-paginated-response.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { BulkDeleteDto } from '../common/dto/bulk-delete.dto.js';
import { ImportPatientsDto } from './dto/import-patients.dto.js';
import { PatientListItemDto } from './dto/patient-list-item.dto.js';
import { TransferPatientDto } from './dto/transfer-patient.dto.js';
import { QueryPatientsDto } from './dto/query-patients.dto.js';
import { UpdatePatientDto } from './dto/update-patient.dto.js';
import { PatientsService } from './patients.service.js';

@ApiTags('Patients')
@ApiBearerAuth()
@ApiCommonErrors()
@Controller('patients')
export class PatientsController {
  constructor(private readonly patients: PatientsService) {}

  @Get()
  @ApiOperation({ summary: 'List all patients with search, filters and pagination' })
  @ApiPaginatedResponse(PatientListItemDto)
  findAll(@Query() query: QueryPatientsDto) {
    return this.patients.findAll(query);
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="patients.csv"')
  @ApiOperation({ summary: 'Download patients as CSV (same filters as the list)' })
  exportCsv(@Query() query: QueryPatientsDto) {
    return this.patients.exportCsv(query);
  }

  @Post('import')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Bulk create patients from parsed CSV rows, max 500 (ADMIN)' })
  importRows(@Body() dto: ImportPatientsDto) {
    return this.patients.importRows(dto);
  }

  @Post('bulk-delete')
  @Roles(Role.ADMIN)
  @HttpCode(200)
  @ApiOperation({ summary: 'Delete several patients at once, max 100 (ADMIN)' })
  bulkDelete(@Body() dto: BulkDeleteDto) {
    return this.patients.bulkRemove(dto.ids);
  }

  // :id route er age rakhte hobe
  @Get('filter-options')
  @ApiOperation({ summary: 'Distinct conditions for the filter dropdown' })
  filterOptions() {
    return this.patients.filterOptions();
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a patient by id' })
  @ApiOkResponse({ type: PatientListItemDto })
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.patients.findOne(id);
  }

  @Patch(':id')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Edit patient information (ADMIN)' })
  @ApiOkResponse({ type: PatientListItemDto })
  update(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: UpdatePatientDto) {
    return this.patients.update(id, dto);
  }

  @Post(':id/transfer')
  @Roles(Role.ADMIN)
  @HttpCode(200)
  @ApiOperation({ summary: 'Move a patient to another doctor (ADMIN)' })
  @ApiOkResponse({ type: PatientListItemDto })
  transfer(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: TransferPatientDto) {
    return this.patients.transfer(id, dto.doctorId);
  }

  @Delete(':id')
  @Roles(Role.ADMIN)
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a patient (ADMIN)' })
  @ApiNoContentResponse({ description: 'Patient deleted' })
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    await this.patients.remove(id);
  }
}