import { Component, ElementRef, OnDestroy, OnInit, ViewChild } from '@angular/core';
import {
  AbstractControl,
  FormBuilder,
  FormGroup,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { ActivatedRoute, Router } from '@angular/router';
import { Subscription } from 'rxjs';

import {
  IAutor,
  ICategoria,
  ILibro,
} from 'src/shared/interfaces/libro.interface';
import { BibliotecaService } from 'src/shared/services/biblioteca.service';
import { LibroService } from 'src/shared/services/libro.service';
import { ThemeService } from 'src/shared/services/theme.service';
import { UploadService } from 'src/shared/services/upload.service';

type FormMode = 'create' | 'edit' | 'view';

function requireAtLeastOneAuthor(
  control: AbstractControl,
): ValidationErrors | null {
  return Array.isArray(control.value) && control.value.length > 0
    ? null
    : { required: true };
}

interface BookUserState {
  favorite: boolean;
  reading: boolean;
  downloaded: boolean;
  lists: string[];
}

@Component({
  selector: 'app-guardar-book',
  templateUrl: './guardar-book.component.html',
  styleUrls: ['./guardar-book.component.css'],
})
export class GuardarBookComponent implements OnInit, OnDestroy {
  private readonly stateKey = 'biblioteca_user_state';
  private paramSub?: Subscription;
  private valueSub?: Subscription;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private conversionPollTimer: ReturnType<typeof setInterval> | null = null;
  converting = false;

  form: FormGroup;
  mod: FormMode = 'create';
  categorias: ICategoria[] = [];
  autores: IAutor[] = [];
  id = 0;
  libroCount = 0;
  libro!: ILibro;
  saving = false;

  @ViewChild('bookFileInput') bookFileInput?: ElementRef<HTMLInputElement>;
  @ViewChild('coverFileInput') coverFileInput?: ElementRef<HTMLInputElement>;

  readonly maxBookFileMb = 100;
  readonly maxCoverFileMb = 10;
  bookUploading = false;
  coverUploading = false;
  bookFileName = '';
  bookFileMeta = '';
  coverFileName = '';

  preview = {
    titulo: '',
    autor: '',
    categoria: '',
    coverUrl: '',
    favorite: false,
  };

  selectedFavorite = false;
  selectedLists: string[] = [];
  readonly listOptions = ['Quiero leer', 'Estudio semanal'];

  toastMessage = '';
  toastVisible = false;

  constructor(
    private fb: FormBuilder,
    private router: Router,
    private activateRoute: ActivatedRoute,
    private librosService: LibroService,
    private uploadService: UploadService,
    private bibliotecaService: BibliotecaService,
    public readonly themeService: ThemeService,
  ) {
    this.form = this.fb.group({
      libr_titulo: ['', [Validators.required]],
      libr_descripcion: [''],
      libr_urlImagen: ['', Validators.required],
      libr_urlFile: ['', Validators.required],
      libr_cat_codigo: [null as number | null, Validators.required],
      autores: [[] as number[], [requireAtLeastOneAuthor]],
      libr_estado: [true],
    });
  }

  ngOnInit(): void {
    this.loadCount();
    this.loadCatalog();

    this.valueSub = this.form.valueChanges.subscribe(() => this.updatePreview());

    this.paramSub = this.activateRoute.params.subscribe((param) => {
      const modParam = param['mod'];
      this.id = param['id'] && param['id'] !== '0' ? Number(param['id']) : 0;

      if (this.id === 0) {
        this.mod = 'create';
        this.updatePreview();
        return;
      }

      this.mod = modParam === 'view' ? 'view' : 'edit';

      this.librosService.findOne(this.id).subscribe({
        next: (res) => {
          this.libro = res.data;
          this.form.patchValue({
            libr_titulo: res.data.libr_titulo,
            libr_descripcion: res.data.libr_descripcion ?? '',
            libr_urlImagen: res.data.libr_urlImagen,
            libr_urlFile: res.data.libr_urlFile,
            libr_cat_codigo:
              res.data.libr_cat_codigo ?? res.data.categoria?.cat_codigo ?? null,
            autores: (res.data.autores ?? []).map((autor) => autor.aut_codigo),
            libr_estado: res.data.libr_estado ?? true,
          });
          this.bookFileName = this.fileNameFromUrl(res.data.libr_urlFile);
          this.bookFileMeta = this.fileMetaFromUrl(res.data.libr_urlFile);
          this.coverFileName = this.fileNameFromUrl(res.data.libr_urlImagen);
          this.loadUserState(this.id);
          this.updatePreview();
          if (this.mod === 'view') {
            this.form.disable();
          }
          if (this.isConverting(this.libro)) {
            this.startConversionPolling();
          }
        },
        error: (error) => {
          this.showToast(
            error?.error?.error?.message ?? 'No se pudo cargar el libro',
          );
        },
      });
    });
  }

  ngOnDestroy(): void {
    this.paramSub?.unsubscribe();
    this.valueSub?.unsubscribe();
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.stopConversionPolling();
  }

  toggleTheme(): void {
    this.themeService.toggle();
  }

  isConverting(libro: ILibro | null | undefined): boolean {
    return (
      libro?.libr_conversion_estado === 'pendiente' ||
      libro?.libr_conversion_estado === 'procesando'
    );
  }

  get conversionLabel(): string {
    if (!this.libro) return '';
    if (this.isConverting(this.libro)) {
      return this.libro.libr_conversion_estado === 'pendiente'
        ? 'Conversión a EPUB en cola'
        : 'Convirtiendo a EPUB...';
    }
    if (this.libro.libr_urlEpub) return 'Versión EPUB disponible';
    if (this.libro.libr_formato !== 'pdf') return '';
    switch (this.libro.libr_conversion_estado) {
      case 'error':
        return 'Conversión a EPUB fallida';
      case 'listo':
        return 'Versión EPUB disponible';
      default:
        return 'Sin versión EPUB';
    }
  }

  get canConvert(): boolean {
    return (
      !!this.libro &&
      this.mod === 'edit' &&
      this.libro.libr_formato === 'pdf' &&
      !this.libro.libr_urlEpub &&
      !this.isConverting(this.libro)
    );
  }

  get canReconvert(): boolean {
    return (
      !!this.libro &&
      this.mod === 'edit' &&
      this.libro.libr_formato === 'pdf' &&
      !!this.libro.libr_urlFile &&
      !this.isConverting(this.libro) &&
      (!!this.libro.libr_urlEpub || this.libro.libr_conversion_estado === 'listo')
    );
  }

  convertToEpub(force: boolean = false): void {
    if (!this.libro?.libr_codigo || this.converting) return;
    this.converting = true;
    this.librosService.convertirLibro(this.libro.libr_codigo, force).subscribe({
      next: (res) => {
        this.converting = false;
        this.applyConversionStatus(res.data);
        this.showToast(
          force
            ? 'Reconversión a EPUB encolada'
            : 'Conversión a EPUB encolada',
        );
        if (this.isConverting(this.libro)) {
          this.startConversionPolling();
        }
      },
      error: (error) => {
        this.converting = false;
        this.showToast(
          error?.error?.error?.message ?? 'No se pudo encolar la conversión',
        );
      },
    });
  }

  private applyConversionStatus(status: {
    libr_conversion_estado: string;
    libr_conversion_error: string | null;
    libr_convertido_en: string | null;
    libr_urlEpub: string | null;
  }): void {
    if (!this.libro) return;
    this.libro = {
      ...this.libro,
      libr_conversion_estado:
        status.libr_conversion_estado as ILibro['libr_conversion_estado'],
      libr_conversion_error: status.libr_conversion_error,
      libr_convertido_en: status.libr_convertido_en,
      libr_urlEpub: status.libr_urlEpub,
    };
  }

  private startConversionPolling(): void {
    this.stopConversionPolling();
    if (!this.id) return;
    this.conversionPollTimer = setInterval(() => {
      this.librosService.getConversionStatus(this.id).subscribe({
        next: (res) => {
          this.applyConversionStatus(res.data);
          const estado = res.data.libr_conversion_estado;
          if (estado === 'listo') {
            this.stopConversionPolling();
            this.showToast('El EPUB está listo para leer');
          } else if (estado === 'error') {
            this.stopConversionPolling();
            this.showToast(
              res.data.libr_conversion_error ??
                'La conversión a EPUB falló',
            );
          }
        },
        error: () => undefined,
      });
    }, 4000);
  }

  private stopConversionPolling(): void {
    if (this.conversionPollTimer) {
      clearInterval(this.conversionPollTimer);
      this.conversionPollTimer = null;
    }
  }

  private loadCount(): void {
    this.librosService.findAll().subscribe({
      next: (res) => {
        this.libroCount = res.data.length;
      },
      error: () => undefined,
    });
  }

  private loadCatalog(): void {
    this.librosService.findCategorias().subscribe({
      next: (res) => {
        this.categorias = res.data;
        this.updatePreview();
      },
      error: (error) => {
        this.showToast(
          error?.error?.error?.message ?? 'No se pudieron cargar las categorías',
        );
      },
    });

    this.librosService.findAutores().subscribe({
      next: (res) => {
        this.autores = res.data;
        this.updatePreview();
      },
      error: (error) => {
        this.showToast(
          error?.error?.error?.message ?? 'No se pudieron cargar los autores',
        );
      },
    });
  }

  private loadUserState(id: number): void {
    try {
      const raw = localStorage.getItem(this.stateKey);
      const all: Record<number, BookUserState> = raw ? JSON.parse(raw) : {};
      const state = all[id];
      this.selectedFavorite = state?.favorite ?? false;
      this.selectedLists = state?.lists ?? [];
    } catch {
      this.selectedFavorite = false;
      this.selectedLists = [];
    }
  }

  private persistUserState(id: number | undefined): void {
    if (!id) return;
    try {
      const raw = localStorage.getItem(this.stateKey);
      const all: Record<number, BookUserState> = raw ? JSON.parse(raw) : {};
      const previous: BookUserState = all[id] ?? {
        favorite: false,
        reading: false,
        downloaded: false,
        lists: [],
      };
      all[id] = {
        ...previous,
        favorite: this.selectedFavorite,
        lists: this.selectedLists,
      };
      localStorage.setItem(this.stateKey, JSON.stringify(all));
    } catch {
      // Storage not available; organization state is best-effort.
    }

    this.bibliotecaService
      .saveOrganizacion(id, this.selectedFavorite, this.selectedLists)
      .subscribe({ error: () => undefined });
  }

  updatePreview(): void {
    const value = this.form.getRawValue();
    const categoria = this.categorias.find(
      (cat) => cat.cat_codigo === Number(value.libr_cat_codigo),
    );
    const selectedIds: number[] = value.autores ?? [];
    const autoresNombre = this.autores
      .filter((autor) => selectedIds.includes(autor.aut_codigo))
      .map((autor) => autor.aut_nombre)
      .join(', ');

    this.preview = {
      titulo: (value.libr_titulo ?? '').trim() || 'Título del nuevo libro',
      autor: autoresNombre || 'Nombre del autor',
      categoria: categoria?.cat_nombre || 'Sin categoría',
      coverUrl: (value.libr_urlImagen ?? '').trim(),
      favorite: this.selectedFavorite,
    };
  }

  isAutorSelected(autCodigo: number): boolean {
    const selected: number[] = this.form.get('autores')?.value ?? [];
    return selected.includes(autCodigo);
  }

  toggleAutor(autCodigo: number): void {
    if (this.mod === 'view') return;
    const control = this.form.get('autores');
    const selected: number[] = [...(control?.value ?? [])];
    const next = selected.includes(autCodigo)
      ? selected.filter((id) => id !== autCodigo)
      : [...selected, autCodigo];
    control?.setValue(next);
    control?.markAsTouched();
  }

  get pageTitle(): string {
    if (this.mod === 'view') return 'Detalle del libro';
    if (this.mod === 'edit') return 'Editar libro';
    return 'Cargar nuevo libro';
  }

  get pageDescription(): string {
    if (this.mod === 'view') {
      return 'Revisa la ficha bibliográfica y el archivo asociado a esta obra de tu colección.';
    }
    if (this.mod === 'edit') {
      return 'Actualiza los datos bibliográficos del libro, su enlace de archivo o portada y su categoría.';
    }
    return 'Añade un archivo PDF o EPUB a tu colección personal, completa su ficha bibliográfica y asígnalo a una categoría.';
  }

  get submitLabel(): string {
    return this.mod === 'edit' ? 'Guardar cambios' : 'Guardar en biblioteca';
  }

  get fileUrl(): string {
    return (this.form.get('libr_urlFile')?.value ?? '').trim();
  }

  get fileName(): string {
    return this.bookFileName || this.fileNameFromUrl(this.fileUrl);
  }

  get fileMeta(): string {
    return this.bookFileMeta || this.fileMetaFromUrl(this.fileUrl);
  }

  private fileNameFromUrl(url: string | undefined | null): string {
    if (!url) return '';
    try {
      const clean = url.split('?')[0].split('#')[0];
      const name = clean.substring(clean.lastIndexOf('/') + 1);
      return decodeURIComponent(name) || url;
    } catch {
      return url;
    }
  }

  private fileMetaFromUrl(url: string | undefined | null): string {
    if (!url) return '';
    const lower = url.toLowerCase();
    if (lower.includes('.epub')) return 'EPUB · enlace externo';
    if (lower.includes('.pdf')) return 'PDF · enlace externo';
    if (lower.match(/\.(jpg|jpeg|png|webp)(\?|#|$)/)) return 'Imagen · enlace externo';
    return 'Archivo · enlace externo';
  }

  private extensionOf(name: string): string {
    const clean = name.split('?')[0];
    const index = clean.lastIndexOf('.');
    return index >= 0 ? clean.substring(index + 1).toLowerCase() : '';
  }

  private fileFormatLabel(name: string, mimeType: string): string {
    const ext = this.extensionOf(name);
    if (ext) return ext.toUpperCase();
    if (mimeType === 'application/pdf') return 'PDF';
    if (mimeType === 'application/epub+zip') return 'EPUB';
    if (mimeType.startsWith('image/')) return mimeType.split('/')[1].toUpperCase();
    return 'ARCHIVO';
  }

  private formatSize(bytes: number): string {
    const mb = bytes / (1024 * 1024);
    if (mb >= 1) return `${mb.toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  }

  onBookFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (file) {
      this.uploadBookFile(file, input);
    }
  }

  onBookDrop(event: DragEvent): void {
    event.preventDefault();
    if (this.mod === 'view' || this.bookUploading) return;
    const file = event.dataTransfer?.files?.[0];
    if (file) {
      this.uploadBookFile(file);
    }
  }

  onBookDragOver(event: DragEvent): void {
    event.preventDefault();
  }

  private uploadBookFile(file: File, input?: HTMLInputElement): void {
    if (this.mod === 'view' || this.bookUploading) return;

    const ext = this.extensionOf(file.name);
    if (!['pdf', 'epub'].includes(ext)) {
      this.showToast('El archivo debe ser PDF o EPUB');
      if (input) input.value = '';
      return;
    }
    if (file.size > this.maxBookFileMb * 1024 * 1024) {
      this.showToast(`El archivo supera los ${this.maxBookFileMb} MB`);
      if (input) input.value = '';
      return;
    }

    this.bookUploading = true;
    this.uploadService.upload(file, 'books').subscribe({
      next: (res) => {
        this.form.get('libr_urlFile')?.setValue(res.data.url);
        this.bookFileName = res.data.fileName;
        this.bookFileMeta = `${this.fileFormatLabel(res.data.fileName, res.data.mimeType)} · ${this.formatSize(res.data.size)}`;
        this.bookUploading = false;
        this.showToast('Archivo subido correctamente');
      },
      error: (error) => {
        this.bookUploading = false;
        if (input) input.value = '';
        this.showToast(
          error?.error?.error?.message ?? 'No se pudo subir el archivo',
        );
      },
    });
  }

  onCoverSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    this.uploadCoverFile(file, input);
  }

  private uploadCoverFile(file: File, input?: HTMLInputElement): void {
    if (this.mod === 'view' || this.coverUploading) return;

    const ext = this.extensionOf(file.name);
    if (!['jpg', 'jpeg', 'png', 'webp'].includes(ext)) {
      this.showToast('La portada debe ser JPG, PNG o WebP');
      if (input) input.value = '';
      return;
    }
    if (file.size > this.maxCoverFileMb * 1024 * 1024) {
      this.showToast(`La portada supera los ${this.maxCoverFileMb} MB`);
      if (input) input.value = '';
      return;
    }

    this.coverUploading = true;
    this.uploadService.upload(file, 'covers').subscribe({
      next: (res) => {
        this.form.get('libr_urlImagen')?.setValue(res.data.url);
        this.coverFileName = res.data.fileName;
        this.coverUploading = false;
        this.showToast('Portada subida correctamente');
      },
      error: (error) => {
        this.coverUploading = false;
        if (input) input.value = '';
        this.showToast(
          error?.error?.error?.message ?? 'No se pudo subir la portada',
        );
      },
    });
  }

  removeBookFile(): void {
    if (this.mod === 'view') return;
    this.form.get('libr_urlFile')?.setValue('');
    this.bookFileName = '';
    this.bookFileMeta = '';
    if (this.bookFileInput) {
      this.bookFileInput.nativeElement.value = '';
    }
  }

  removeCoverImage(): void {
    if (this.mod === 'view') return;
    this.form.get('libr_urlImagen')?.setValue('');
    this.coverFileName = '';
    if (this.coverFileInput) {
      this.coverFileInput.nativeElement.value = '';
    }
  }

  isInvalid(controlName: string): boolean {
    const control = this.form.get(controlName);
    return !!control && control.invalid && (control.touched || control.dirty);
  }

  toggleFavoriteChip(): void {
    this.selectedFavorite = !this.selectedFavorite;
    this.updatePreview();
  }

  isListSelected(listName: string): boolean {
    return this.selectedLists.includes(listName);
  }

  toggleListChip(listName: string): void {
    if (this.selectedLists.includes(listName)) {
      this.selectedLists = this.selectedLists.filter(
        (item) => item !== listName,
      );
    } else {
      this.selectedLists = [...this.selectedLists, listName];
    }
  }

  fillStyle(favorite: boolean): string {
    return favorite ? "'FILL' 1" : "'FILL' 0";
  }

  onSubmit(): void {
    if (this.mod === 'view' || this.saving || this.bookUploading || this.coverUploading) return;
    if (this.form.invalid) {
      this.form.markAllAsTouched();
      this.showToast('Completa los campos obligatorios');
      return;
    }

    this.saving = true;
    const raw = this.form.getRawValue();
    const payload = {
      libr_titulo: raw.libr_titulo,
      libr_descripcion: raw.libr_descripcion,
      libr_urlImagen: raw.libr_urlImagen,
      libr_urlFile: raw.libr_urlFile,
      libr_cat_codigo: raw.libr_cat_codigo,
      autores: raw.autores as number[],
      libr_estado: raw.libr_estado,
    };

    if (this.id !== 0) {
      this.librosService.update(this.id, payload).subscribe({
        next: (res) => {
          this.saving = false;
          this.persistUserState(res.data.libr_codigo);
          this.showToast(`"${res.data.libr_titulo}" actualizado correctamente`);
          setTimeout(() => this.router.navigateByUrl('books'), 700);
        },
        error: (error) => {
          this.saving = false;
          this.showToast(
            error?.error?.error?.message ?? 'No se pudo guardar el libro',
          );
        },
      });
    } else {
      this.librosService.create(payload).subscribe({
        next: (res) => {
          this.saving = false;
          this.persistUserState(res.data.libr_codigo);
          this.showToast(`"${res.data.libr_titulo}" guardado en tu biblioteca`);
          setTimeout(() => this.router.navigateByUrl('books'), 700);
        },
        error: (error) => {
          this.saving = false;
          this.showToast(
            error?.error?.error?.message ?? 'No se pudo guardar el libro',
          );
        },
      });
    }
  }

  goToBack(): void {
    this.router.navigateByUrl('books');
  }

  showToast(message: string): void {
    this.toastMessage = message;
    this.toastVisible = true;
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.toastVisible = false;
    }, 2600);
  }
}
