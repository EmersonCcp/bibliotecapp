import { TestBed } from '@angular/core/testing';
import {
  HttpClientTestingModule,
  HttpTestingController,
} from '@angular/common/http/testing';
import { ReaderService } from './reader.service';
import { AuthService } from './auth.service';
import { environment } from 'src/environments/environment';
import { ApiResponse } from '../interfaces/api-response.interface';

const META = { timestamp: '2026-01-01T00:00:00.000Z', version: 'v1' };

describe('ReaderService', () => {
  let service: ReaderService;
  let http: HttpTestingController;
  let authSpy: jasmine.SpyObj<AuthService>;

  beforeEach(() => {
    authSpy = jasmine.createSpyObj<AuthService>('AuthService', ['getToken']);
    authSpy.getToken.and.returnValue('token-123');

    TestBed.configureTestingModule({
      imports: [HttpClientTestingModule],
      providers: [ReaderService, { provide: AuthService, useValue: authSpy }],
    });

    service = TestBed.inject(ReaderService);
    http = TestBed.inject(HttpTestingController);
  });

  afterEach(() => {
    http.verify();
  });

  it('gets progress with auth header', () => {
    service.getProgreso(3).subscribe();
    const req = http.expectOne(`${environment.apiURL}/libros/3/progreso`);
    expect(req.request.method).toBe('GET');
    expect(req.request.headers.get('Authorization')).toBe('Bearer token-123');
    req.flush({ ok: true, data: null, meta: META } as ApiResponse<null>);
  });

  it('saves progress via PUT', () => {
    const payload = { cfi: 'epubcfi(/6/4!/4/2/2)', porcentaje: 42 };
    service.saveProgreso(3, payload).subscribe();
    const req = http.expectOne(`${environment.apiURL}/libros/3/progreso`);
    expect(req.request.method).toBe('PUT');
    expect(req.request.body).toEqual(payload);
    req.flush({ ok: true, data: payload, meta: META });
  });

  it('creates annotations via POST with payload', () => {
    const payload = {
      cfi_range: 'epubcfi(/6/4!/4/2/2,/1:0,/1:5)',
      texto: 'hola',
      color: 'green' as const,
      nota: 'nota',
    };
    service.addAnotacion(3, payload).subscribe();
    const req = http.expectOne(`${environment.apiURL}/libros/3/anotaciones`);
    expect(req.request.method).toBe('POST');
    expect(req.request.body).toEqual(payload);
    req.flush({ ok: true, data: { ano_codigo: 1 }, meta: META });
  });

  it('lists markers and deletes one by id', () => {
    service.getMarcadores(3).subscribe();
    const listReq = http.expectOne(
      `${environment.apiURL}/libros/3/marcadores`,
    );
    expect(listReq.request.method).toBe('GET');
    listReq.flush({ ok: true, data: [], meta: { ...META, paging: undefined } });

    service.deleteMarcador(3, 9).subscribe();
    const delReq = http.expectOne(
      `${environment.apiURL}/libros/3/marcadores/9`,
    );
    expect(delReq.request.method).toBe('DELETE');
    delReq.flush({ ok: true, data: { mar_codigo: 9 }, meta: META });
  });
});
