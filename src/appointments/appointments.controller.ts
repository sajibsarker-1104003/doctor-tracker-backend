import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import { ApiCommonErrors } from '../common/decorators/api-common-errors.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import type { AuthUser } from '../auth/auth.types.js';
import { AppointmentsService } from './appointments.service.js';
import { CreateAppointmentDto } from './dto/create-appointment.dto.js';
import { QueryAppointmentsDto } from './dto/query-appointments.dto.js';
import { SetAvailabilityDto } from './dto/set-availability.dto.js';
import { UpdateAppointmentDto } from './dto/update-appointment.dto.js';

@ApiTags('Appointments')
@ApiBearerAuth()
@ApiCommonErrors()
@Controller()
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Get('appointments')
  @ApiOperation({
    summary: 'List appointments (filter by doctor, patient, status, date). DOCTOR role sees only own schedule.',
  })
  findAll(@Query() query: QueryAppointmentsDto, @CurrentUser() user: AuthUser) {
    const scope =
      user.role === Role.DOCTOR ? user.doctorId : undefined;
    return this.appointments.findAll(query, scope);
  }

  @Get('appointments/:id')
  @ApiOperation({ summary: 'Get an appointment' })
  findOne(@Param('id', ParseObjectIdPipe) id: string) {
    return this.appointments.findOne(id);
  }

  @Post('appointments')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: 'Book an appointment (ADMIN). 409 on a clashing slot' })
  create(@Body() dto: CreateAppointmentDto) {
    return this.appointments.create(dto);
  }

  @Patch('appointments/:id')
  @Roles(Role.ADMIN, Role.DOCTOR)
  @ApiOperation({
    summary: 'Reschedule / status (ADMIN any; DOCTOR only own appointments, status only recommended)',
  })
  update(
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateAppointmentDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.appointments.update(id, dto, user);
  }

  @Delete('appointments/:id')
  @Roles(Role.ADMIN)
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete an appointment (ADMIN)' })
  async remove(@Param('id', ParseObjectIdPipe) id: string) {
    await this.appointments.remove(id);
  }

  @Get('doctors/:id/availability')
  @ApiOperation({ summary: "A doctor's weekly working hours" })
  getAvailability(@Param('id', ParseObjectIdPipe) id: string) {
    return this.appointments.getAvailability(id);
  }

  @Put('doctors/:id/availability')
  @Roles(Role.ADMIN)
  @ApiOperation({ summary: "Replace a doctor's weekly working hours (ADMIN)" })
  setAvailability(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: SetAvailabilityDto) {
    return this.appointments.setAvailability(id, dto);
  }
}
