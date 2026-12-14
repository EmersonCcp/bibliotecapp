import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AuthService } from './auth.service';
import { ApiResponse } from '../interfaces/api-response.interface';

export interface OrganizacionUsuario {
  favoritos: number[];
  listas: { lis_codigo: number; lis_nombre: string; libros: number[] }[];
}

export interface OrganizacionLibro {
  libr_codigo: number;
  favorite: boolean;
  lists: string[];
}

@Injectable({
  providedIn: 'root',
})
export class BibliotecaService {
  private baseUrl = `${environment.apiURL}/biblioteca`;

  constructor(
    private http: HttpClient,
    private authService: AuthService,
  ) {}

  private headers(): HttpHeaders {
    const token = this.authService.getToken();
    let headers = new HttpHeaders();
    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }
    return headers;
  }

  getOrganizacion(): Observable<ApiResponse<OrganizacionUsuario>> {
    return this.http.get<ApiResponse<OrganizacionUsuario>>(
      `${this.baseUrl}/organizacion`,
      { headers: this.headers() },
    );
  }

  saveOrganizacion(
    librCodigo: number,
    favorite: boolean,
    lists: string[],
  ): Observable<ApiResponse<OrganizacionLibro>> {
    return this.http.put<ApiResponse<OrganizacionLibro>>(
      `${this.baseUrl}/libros/${librCodigo}/organizacion`,
      { favorite, lists },
      { headers: this.headers() },
    );
  }
}
