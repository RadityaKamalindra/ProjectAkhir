import { ApiProperty } from '@nestjs/swagger';
import { IsEmail, IsNotEmpty, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';
import { Transform } from 'class-transformer';

const trimLower = ({ value }: { value: any }) => (typeof value === 'string' ? value.trim().toLowerCase() : value);

export class RequestActivationDto {
  @ApiProperty({ example: '1234567890', description: 'NIS Yayasan' })
  @IsString() @IsNotEmpty() @MaxLength(30) @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  nis: string;

  @ApiProperty({ example: 'nama_34jurusan@student.smktelkom-mlg.sch.id' })
  @IsEmail() @MaxLength(120) @Transform(trimLower)
  email: string;
}

export class ConfirmActivationDto extends RequestActivationDto {
  @ApiProperty({ example: '123456' })
  @IsString() @Length(6, 6) @Matches(/^\d{6}$/)
  code: string;

  @ApiProperty({ example: 'PasswordKuat123!', description: 'Min 10 karakter, harus ada huruf & angka. Bukan password sekolah.' })
  @IsString() @MinLength(10) @MaxLength(72)
  @Matches(/^(?=.*[A-Za-z])(?=.*\d).+$/, { message: 'Password harus mengandung huruf dan angka' })
  password: string;
}

export class LoginDto {
  @ApiProperty() @IsEmail() @MaxLength(120) @Transform(trimLower)
  email: string;

  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(72)
  password: string;
}

export class RefreshDto {
  @ApiProperty() @IsString() @IsNotEmpty() @MaxLength(200)
  refreshToken: string;
}
