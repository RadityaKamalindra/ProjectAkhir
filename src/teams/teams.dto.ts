import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean, IsNotEmpty, IsString, IsUUID, MaxLength } from 'class-validator';
import { Transform } from 'class-transformer';

export class CreateTeamDto {
  @ApiProperty() @IsUUID() competitionId: string;
  @ApiProperty({ example: 'Tim Garuda' }) @IsString() @IsNotEmpty() @MaxLength(80) name: string;
}
export class InviteMemberDto {
  @ApiProperty({ description: 'NIS siswa yang diundang' }) @IsString() @IsNotEmpty() @MaxLength(30)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  studentNumber: string;
}
export class RespondInviteDto {
  @ApiProperty() @IsBoolean() accept: boolean;
}
