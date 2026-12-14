import {
  fakeAsync,
  TestBed,
  tick,
} from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { of } from 'rxjs';
import { BookReaderComponent } from './reader.component';
import { LibroService } from 'src/shared/services/libro.service';
import { ReaderService } from 'src/shared/services/reader.service';
import { AuthService } from 'src/shared/services/auth.service';

const META = { timestamp: '2026-01-01T00:00:00.000Z', version: 'v1' };

describe('BookReaderComponent', () => {
  let librosSpy: jasmine.SpyObj<LibroService>;
  let readerSpy: jasmine.SpyObj<ReaderService>;
  let authSpy: jasmine.SpyObj<AuthService>;

  beforeEach(() => {
    localStorage.clear();
    librosSpy = jasmine.createSpyObj<LibroService>('LibroService', ['findOne']);
    readerSpy = jasmine.createSpyObj<ReaderService>('ReaderService', [
      'getProgreso',
      'saveProgreso',
      'getMarcadores',
      'addMarcador',
      'deleteMarcador',
      'getAnotaciones',
      'addAnotacion',
      'updateAnotacion',
      'deleteAnotacion',
    ]);
    authSpy = jasmine.createSpyObj<AuthService>('AuthService', ['getToken']);
    authSpy.getToken.and.returnValue('token-123');

    librosSpy.findOne.and.returnValue(
      of({
        ok: true,
        data: {
          libr_codigo: 3,
          libr_titulo: 'Libro de prueba',
          libr_descripcion: '',
          libr_urlImagen: '',
          libr_urlFile: 'http://api.test/api/storage/files/books/libro.epub',
          libr_formato: 'epub',
          libr_urlEpub: null,
          categoria: { cat_codigo: 1, cat_nombre: 'Catecismo' },
          autores: [{ aut_codigo: 1, aut_nombre: 'Autor' }],
          libr_estado: true,
          libr_cantidad_vistas: 0,
        },
        meta: META,
      }) as any,
    );
    readerSpy.getProgreso.and.returnValue(
      of({ ok: true, data: null, meta: META }) as any,
    );
    readerSpy.getMarcadores.and.returnValue(
      of({ ok: true, data: [], meta: META }) as any,
    );
    readerSpy.getAnotaciones.and.returnValue(
      of({ ok: true, data: [], meta: META }) as any,
    );

    TestBed.configureTestingModule({
      imports: [CommonModule, FormsModule],
      declarations: [BookReaderComponent],
      providers: [
        { provide: LibroService, useValue: librosSpy },
        { provide: ReaderService, useValue: readerSpy },
        { provide: AuthService, useValue: authSpy },
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: { get: () => '3' } } },
        },
        { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      ],
    });
  });

  function createComponent() {
    const fixture = TestBed.createComponent(BookReaderComponent);
    return { fixture, component: fixture.componentInstance };
  }

  it('loads the book from the API and opens the EPUB reader', fakeAsync(() => {
    const { component } = createComponent();
    const openSpy = spyOn<any>(component, 'openEpub').and.returnValue(
      Promise.resolve(),
    );

    component.ngOnInit();
    tick(0);

    expect(librosSpy.findOne).toHaveBeenCalledWith(3);
    expect(component.libro?.libr_titulo).toBe('Libro de prueba');
    expect(component.readerMode).toBe('epub');
    expect(openSpy).toHaveBeenCalledWith(
      'http://api.test/api/storage/files/books/libro.epub',
    );
  }));

  it('applies saved annotations as highlights when loading', async () => {
    const { component } = createComponent();
    component.id = 3;
    component.loggedIn = true;
    const annotation = {
      ano_codigo: 1,
      libr_codigo: 3,
      cfi_range: 'epubcfi(/6/4!/4/2/2,/1:0,/1:5)',
      texto: 'hola',
      color: 'green',
      nota: 'nota',
      creado_en: '2026-01-01T00:00:00.000Z',
    };
    readerSpy.getAnotaciones.and.returnValue(
      of({ ok: true, data: [annotation], meta: META }) as any,
    );
    const highlight = jasmine.createSpy('highlight');
    (component as any).rendition = { annotations: { highlight } };

    await (component as any).loadAnnotations();

    expect(readerSpy.getAnotaciones).toHaveBeenCalledWith(3);
    expect(highlight).toHaveBeenCalled();
    expect(highlight).toHaveBeenCalledWith(
      annotation.cfi_range,
      { id: annotation.ano_codigo },
      undefined,
      'epubjs-hl',
      jasmine.objectContaining({ fill: '#BBF7D0' }),
    );
  });

  it('saves a selection as an annotation through the API', () => {
    const { component } = createComponent();
    component.id = 3;
    component.loggedIn = true;
    const saved = {
      ano_codigo: 2,
      libr_codigo: 3,
      cfi_range: 'epubcfi(/6/4!/4/2/2,/1:0,/1:9)',
      texto: 'texto sel',
      color: 'green',
      nota: 'mi nota',
      creado_en: '2026-01-01T00:00:00.000Z',
    };
    readerSpy.addAnotacion.and.returnValue(
      of({ ok: true, data: saved, meta: META }) as any,
    );
    const drawSpy = spyOn<any>(component, 'drawAnnotation');

    component.pendingSelection = {
      cfiRange: saved.cfi_range,
      texto: saved.texto,
      color: 'green',
      nota: 'mi nota',
    };
    component.saveSelection();

    expect(readerSpy.addAnotacion).toHaveBeenCalledWith(3, {
      cfi_range: saved.cfi_range,
      texto: saved.texto,
      color: 'green',
      nota: 'mi nota',
    });
    expect(drawSpy).toHaveBeenCalledWith(saved);
    expect(component.anotaciones).toEqual([saved]);
    expect(component.pendingSelection).toBeNull();
  });

  it('saves reading progress remotely after the debounce', fakeAsync(() => {
    const { component } = createComponent();
    component.id = 3;
    component.loggedIn = true;
    readerSpy.saveProgreso.and.returnValue(
      of({
        ok: true,
        data: { cfi: 'cfi-10', porcentaje: 40 },
        meta: META,
      }) as any,
    );

    (component as any).onRelocated({
      start: { cfi: 'cfi-10', percentage: 0.4, href: 'chapter1.xhtml' },
    });
    expect(component.progress).toBe(40);
    expect(component.currentCfi).toBe('cfi-10');

    tick(600);

    expect(readerSpy.saveProgreso).toHaveBeenCalledWith(3, {
      cfi: 'cfi-10',
      porcentaje: 40,
    });
  }));
});
