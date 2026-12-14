export interface LoginData {
  usu_codigo: number;
  usu_username?: string;
  usu_email?: string;
  usu_password: string;
}

export interface LoginPayload {
  token: string;
  usuario: Usuario;
}

export interface Usuario {
  usu_codigo: number;
  usu_username: string;
  usu_email: string;
}

export interface IChangePassword {
  usu_codigo: number;
  oldPassword: string;
  newPassword: string;
}
