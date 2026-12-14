import { HttpClient, HttpParams } from '@angular/common/http';
import { Injectable } from '@angular/core';
import { Observable } from 'rxjs';
import { environment } from 'src/environments/environment';
import { ApiResponse } from '../interfaces/api-response.interface';

export type UploadFolder = 'covers' | 'books';

export interface UploadResult {
  key: string;
  fileName: string;
  mimeType: string;
  size: number;
  url: string;
}

@Injectable({
  providedIn: 'root',
})
export class UploadService {
  private baseUrl = `${environment.apiURL}/uploads`;

  constructor(private http: HttpClient) {}

  upload(file: File, folder: UploadFolder): Observable<ApiResponse<UploadResult>> {
    const formData = new FormData();
    formData.append('file', file);
    const params = new HttpParams().set('folder', folder);
    return this.http.post<ApiResponse<UploadResult>>(this.baseUrl, formData, {
      params,
    });
  }
}
