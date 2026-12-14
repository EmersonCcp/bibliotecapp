import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { AuthService } from './auth.service';
import {
  ApiListResponse,
  ApiResponse,
} from '../interfaces/api-response.interface';
import {
  AnnotationColor,
  LibroAnotacion,
  LibroMarcador,
  LibroProgreso,
} from '../interfaces/reader.interface';

export interface ProgressPayload {
  cfi: string;
  porcentaje: number;
}

export interface CreateMarkerPayload {
  cfi: string;
  etiqueta?: string;
}

export interface CreateAnnotationPayload {
  cfi_range: string;
  texto?: string;
  color?: AnnotationColor;
  nota?: string;
}

export interface UpdateAnnotationPayload {
  color?: AnnotationColor;
  nota?: string;
}

@Injectable({
  providedIn: 'root',
})
export class ReaderService {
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

  private base(librCodigo: number): string {
    return `${environment.apiURL}/libros/${librCodigo}`;
  }

  getProgreso(librCodigo: number): Observable<ApiResponse<LibroProgreso | null>> {
    return this.http.get<ApiResponse<LibroProgreso | null>>(
      `${this.base(librCodigo)}/progreso`,
      { headers: this.headers() },
    );
  }

  saveProgreso(
    librCodigo: number,
    payload: ProgressPayload,
  ): Observable<ApiResponse<LibroProgreso>> {
    return this.http.put<ApiResponse<LibroProgreso>>(
      `${this.base(librCodigo)}/progreso`,
      payload,
      { headers: this.headers() },
    );
  }

  getMarcadores(librCodigo: number): Observable<ApiListResponse<LibroMarcador>> {
    return this.http.get<ApiListResponse<LibroMarcador>>(
      `${this.base(librCodigo)}/marcadores`,
      { headers: this.headers() },
    );
  }

  addMarcador(
    librCodigo: number,
    payload: CreateMarkerPayload,
  ): Observable<ApiResponse<LibroMarcador>> {
    return this.http.post<ApiResponse<LibroMarcador>>(
      `${this.base(librCodigo)}/marcadores`,
      payload,
      { headers: this.headers() },
    );
  }

  updateMarcador(
    librCodigo: number,
    marcadorId: number,
    payload: { etiqueta?: string },
  ): Observable<ApiResponse<LibroMarcador>> {
    return this.http.patch<ApiResponse<LibroMarcador>>(
      `${this.base(librCodigo)}/marcadores/${marcadorId}`,
      payload,
      { headers: this.headers() },
    );
  }

  deleteMarcador(
    librCodigo: number,
    marcadorId: number,
  ): Observable<ApiResponse<LibroMarcador>> {
    return this.http.delete<ApiResponse<LibroMarcador>>(
      `${this.base(librCodigo)}/marcadores/${marcadorId}`,
      { headers: this.headers() },
    );
  }

  getAnotaciones(librCodigo: number): Observable<ApiListResponse<LibroAnotacion>> {
    return this.http.get<ApiListResponse<LibroAnotacion>>(
      `${this.base(librCodigo)}/anotaciones`,
      { headers: this.headers() },
    );
  }

  addAnotacion(
    librCodigo: number,
    payload: CreateAnnotationPayload,
  ): Observable<ApiResponse<LibroAnotacion>> {
    return this.http.post<ApiResponse<LibroAnotacion>>(
      `${this.base(librCodigo)}/anotaciones`,
      payload,
      { headers: this.headers() },
    );
  }

  updateAnotacion(
    librCodigo: number,
    anotacionId: number,
    payload: UpdateAnnotationPayload,
  ): Observable<ApiResponse<LibroAnotacion>> {
    return this.http.patch<ApiResponse<LibroAnotacion>>(
      `${this.base(librCodigo)}/anotaciones/${anotacionId}`,
      payload,
      { headers: this.headers() },
    );
  }

  deleteAnotacion(
    librCodigo: number,
    anotacionId: number,
  ): Observable<ApiResponse<LibroAnotacion>> {
    return this.http.delete<ApiResponse<LibroAnotacion>>(
      `${this.base(librCodigo)}/anotaciones/${anotacionId}`,
      { headers: this.headers() },
    );
  }
}
