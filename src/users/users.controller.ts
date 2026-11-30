import { Body, Controller, Delete, Get, HttpCode, Param, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Role } from '@prisma/client';
import type { AuthUser } from '../auth/auth.types.js';
import { ApiCommonErrors } from '../common/decorators/api-common-errors.decorator.js';
import { CurrentUser } from '../common/decorators/current-user.decorator.js';
import { Roles } from '../common/decorators/roles.decorator.js';
import { ParseObjectIdPipe } from '../common/pipes/parse-object-id.pipe.js';
import { AdminResetPasswordDto } from './dto/admin-reset-password.dto.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { QueryUsersDto } from './dto/query-users.dto.js';
import { UpdateUserDto } from './dto/update-user.dto.js';
import { UsersService } from './users.service.js';

@ApiTags('Users')
@ApiBearerAuth()
@ApiCommonErrors()
@Roles(Role.ADMIN)
@Controller('users')
export class UsersController {
  constructor(private readonly users: UsersService) {}

  @Get()
  @ApiOperation({ summary: 'List users (ADMIN)' })
  findAll(@Query() query: QueryUsersDto) {
    return this.users.findAll(query);
  }

  @Post()
  @ApiOperation({ summary: 'Create a user (ADMIN)' })
  create(@Body() dto: CreateUserDto) {
    return this.users.create(dto);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Update name, role or active state (ADMIN)' })
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseObjectIdPipe) id: string,
    @Body() dto: UpdateUserDto,
  ) {
    return this.users.update(actor.id, id, dto);
  }

  @Post(':id/reset-password')
  @HttpCode(204)
  @ApiOperation({ summary: "Set a new password for a user and end their sessions (ADMIN)" })
  async resetPassword(@Param('id', ParseObjectIdPipe) id: string, @Body() dto: AdminResetPasswordDto) {
    await this.users.resetPassword(id, dto.newPassword);
  }

  @Post(':id/unlock')
  @HttpCode(204)
  @ApiOperation({ summary: 'Clear a login lockout (ADMIN)' })
  async unlock(@Param('id', ParseObjectIdPipe) id: string) {
    await this.users.unlock(id);
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a user (ADMIN)' })
  async remove(@CurrentUser() actor: AuthUser, @Param('id', ParseObjectIdPipe) id: string) {
    await this.users.remove(actor.id, id);
  }
}
