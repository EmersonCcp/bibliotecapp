import { HttpClient, HttpHeaders, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { AuthService } from './auth.service';
import { environment } from 'src/environments/environment';
import {
  ConversionStatus,
  IAutor,
  ICategoria,
  ILibro,
  LibroPayload,
} from '../interfaces/libro.interface';
import {
  ApiListResponse,
  ApiResponse,
} from '../interfaces/api-response.interface';

@Injectable({
  providedIn: 'root',
})
export class LibroService {
  baseUrl = `${environment.apiURL}/libros`;

  constructor(private http: HttpClient, private authService: AuthService) {}

  private createHeaders() {
    const token = this.authService.getToken();
    let headers = new HttpHeaders();

    if (token) {
      headers = headers.set('Authorization', `Bearer ${token}`);
    }

    return headers;
  }

  findCategorias(): Observable<ApiListResponse<ICategoria>> {
    return this.http.get<ApiListResponse<ICategoria>>(
      `${environment.apiURL}/categorias`,
      { headers: this.createHeaders() }
    );
  }

  findAutores(): Observable<ApiListResponse<IAutor>> {
    return this.http.get<ApiListResponse<IAutor>>(
      `${environment.apiURL}/autores`,
      { headers: this.createHeaders() }
    );
  }

  create(payload: LibroPayload): Observable<ApiResponse<ILibro>> {
    const headers = this.createHeaders();
    return this.http.post<ApiResponse<ILibro>>(`${this.baseUrl}`, payload, {
      headers,
    });
  }

  findWithFilters(
    limit: number = 10,
    page: number = 1,
    query: string = '',
    orderByField: string = 'libr_titulo',
    orderByDirection: 'ASC' | 'DESC' = 'ASC'
  ): Observable<ApiListResponse<ILibro>> {
    const headers = this.createHeaders();
    let params = new HttpParams()
      .set('limit', limit.toString())
      .set('page', page.toString())
      .set('query', query)
      .set('orderByField', orderByField)
      .set('orderByDirection', orderByDirection);

    return this.http.get<ApiListResponse<ILibro>>(`${this.baseUrl}/search`, {
      headers,
      params,
    });
  }

  findAll(): Observable<ApiListResponse<ILibro>> {
    const headers = this.createHeaders();
    return this.http.get<ApiListResponse<ILibro>>(this.baseUrl, { headers });
  }

  findOne(id: number): Observable<ApiResponse<ILibro>> {
    const headers = this.createHeaders();
    return this.http.get<ApiResponse<ILibro>>(`${this.baseUrl}/${id}`, {
      headers,
    });
  }

  update(id: number, payload: Partial<LibroPayload>): Observable<ApiResponse<ILibro>> {
    const headers = this.createHeaders();
    return this.http.put<ApiResponse<ILibro>>(
      `${this.baseUrl}/${id}`,
      payload,
      { headers }
    );
  }

  remove(id: number): Observable<ApiResponse<ILibro>> {
    const headers = this.createHeaders();
    return this.http.delete<ApiResponse<ILibro>>(`${this.baseUrl}/${id}`, {
      headers,
    });
  }

  convertirLibro(
    id: number,
    force: boolean = false
  ): Observable<ApiResponse<ConversionStatus>> {
    const headers = this.createHeaders();
    const url = `${this.baseUrl}/${id}/convertir${force ? '?force=true' : ''}`;
    return this.http.post<ApiResponse<ConversionStatus>>(url, {}, { headers });
  }

  getConversionStatus(id: number): Observable<ApiResponse<ConversionStatus>> {
    const headers = this.createHeaders();
    return this.http.get<ApiResponse<ConversionStatus>>(
      `${this.baseUrl}/${id}/conversion`,
      { headers }
    );
  }
}
