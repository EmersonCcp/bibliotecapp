import {
  Component,
  ElementRef,
  HostListener,
  OnDestroy,
  OnInit,
  ViewChild,
} from '@angular/core';
import { ActivatedRoute, Router } from '@angular/router';
import ePub, { Book, NavItem, Rendition } from 'epubjs';
import * as pdfjsLib from 'pdfjs-dist';
import { firstValueFrom } from 'rxjs';
import { ILibro } from 'src/shared/interfaces/libro.interface';
import {
  AnnotationColor,
  LibroAnotacion,
  LibroMarcador,
} from 'src/shared/interfaces/reader.interface';
import { AuthService } from 'src/shared/services/auth.service';
import { LibroService } from 'src/shared/services/libro.service';
import { ReaderService } from 'src/shared/services/reader.service';
import { ThemeService } from 'src/shared/services/theme.service';

type ReaderTheme = 'light' | 'sepia' | 'dark';
type ReaderPanel = 'toc' | 'search' | 'notes' | null;
type ReaderMode = 'epub' | 'pdf';

pdfjsLib.GlobalWorkerOptions.workerSrc = '/assets/pdfjs/pdf.worker.min.js';

interface TocEntry {
  label: string;
  href: string;
  depth: number;
}

interface SearchResult {
  cfi: string;
  excerpt: string;
}

interface LocalProgress {
  cfi?: string;
  percentage?: number;
}

interface PendingSelection {
  cfiRange: string;
  texto: string;
  color: AnnotationColor;
  nota: string;
  contentsWindow?: Window;
}

const THEMES: ReaderTheme[] = ['light', 'sepia', 'dark'];
const MIN_FONT_SIZE = 80;
const MAX_FONT_SIZE = 180;
const HIGHLIGHT_COLORS: { name: AnnotationColor; label: string; value: string }[] = [
  { name: 'yellow', label: 'Amarillo', value: '#FDE68A' },
  { name: 'green', label: 'Verde', value: '#BBF7D0' },
  { name: 'blue', label: 'Azul', value: '#BFDBFE' },
  { name: 'pink', label: 'Rosa', value: '#FBCFE8' },
];

@Component({
  selector: 'app-book-reader',
  templateUrl: './reader.component.html',
  styleUrls: ['./reader.component.css'],
})
export class BookReaderComponent implements OnInit, OnDestroy {
  @ViewChild('viewer', { static: true }) viewerRef!: ElementRef<HTMLDivElement>;
  @ViewChild('pdfCanvas', { static: true })
  pdfCanvasRef!: ElementRef<HTMLCanvasElement>;

  id = 0;
  libro: ILibro | null = null;
  loading = true;
  errorMessage = '';
  readerMode: ReaderMode | null = null;
  availableModes: ReaderMode[] = [];
  requestedFormat: ReaderMode | null = null;

  private pdfDoc: any = null;
  private pdfRenderTask: any = null;
  pdfPage = 1;
  pdfTotalPages = 0;
  pdfZoom = 1;
  pdfRendering = false;

  private book: Book | null = null;
  private rendition: Rendition | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private lastSavedCfi: string | null = null;

  loggedIn = false;
  toc: TocEntry[] = [];
  panel: ReaderPanel = null;
  searchTerm = '';
  searching = false;
  searchDone = false;
  searchResults: SearchResult[] = [];

  marcadores: LibroMarcador[] = [];
  anotaciones: LibroAnotacion[] = [];
  savingMarker = false;
  savingSelection = false;
  pendingSelection: PendingSelection | null = null;
  readonly highlightColors = HIGHLIGHT_COLORS;

  toastMessage = '';
  toastVisible = false;

  theme: ReaderTheme = 'light';
  fontSize = 100;
  progress = 0;
  currentCfi: string | null = null;
  currentHref: string | null = null;

  constructor(
    private route: ActivatedRoute,
    private router: Router,
    private librosService: LibroService,
    private readerService: ReaderService,
    private authService: AuthService,
    public readonly themeService: ThemeService,
  ) {}

  ngOnInit(): void {
    this.loggedIn = !!this.authService.getToken();
    this.loadPreferences();
    const paramId = Number(this.route.snapshot.paramMap.get('id'));
    if (!paramId || Number.isNaN(paramId)) {
      this.loading = false;
      this.errorMessage = 'Libro inválido';
      return;
    }
    this.id = paramId;
    const requested = this.route.snapshot.queryParamMap?.get('format');
    this.requestedFormat = requested === 'pdf' ? 'pdf' : null;
    this.loadLibro();
  }

  ngOnDestroy(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    if (this.toastTimer) {
      clearTimeout(this.toastTimer);
    }
    this.destroyReader();
  }

  @HostListener('document:keydown', ['$event'])
  onKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    if (
      target &&
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
    ) {
      return;
    }

    if (event.key === 'Escape') {
      this.panel = null;
      this.pendingSelection = null;
      return;
    }

    if (!this.rendition || this.loading || this.errorMessage) return;

    if (event.key === 'ArrowRight' || event.key === 'PageDown') {
      event.preventDefault();
      this.nextPage();
    } else if (event.key === 'ArrowLeft' || event.key === 'PageUp') {
      event.preventDefault();
      this.prevPage();
    }
  }

  private loadPreferences(): void {
    try {
      const savedTheme = localStorage.getItem('reader_theme');
      if (this.themeService.isDark()) {
        this.theme = 'dark';
      } else if (savedTheme === 'sepia') {
        this.theme = 'sepia';
      } else {
        this.theme = 'light';
      }
      const savedFont = Number(localStorage.getItem('reader_font_size'));
      if (savedFont >= MIN_FONT_SIZE && savedFont <= MAX_FONT_SIZE) {
        this.fontSize = savedFont;
      }
    } catch {
      // localStorage not available; keep defaults
    }
  }

  private loadLibro(): void {
    this.loading = true;
    this.librosService.findOne(this.id).subscribe({
      next: (res) => {
        this.libro = res.data;
        const epub = this.epubUrl(res.data);
        const pdf = this.pdfUrl(res.data);
        this.availableModes = [];
        if (epub) this.availableModes.push('epub');
        if (pdf) this.availableModes.push('pdf');

        if (this.availableModes.length === 0) {
          this.loading = false;
          this.errorMessage =
            'Este libro no tiene un archivo disponible para lectura en línea.';
          return;
        }

        if (
          this.requestedFormat === 'pdf' &&
          this.availableModes.includes('pdf')
        ) {
          this.readerMode = 'pdf';
        } else {
          this.readerMode = this.availableModes.includes('epub')
            ? 'epub'
            : 'pdf';
        }
        const mode = this.readerMode;
        setTimeout(() => {
          if (mode === 'epub') {
            void this.openEpub(epub);
          } else {
            void this.openPdf(pdf);
          }
        }, 0);
      },
      error: (error) => {
        this.loading = false;
        this.errorMessage =
          error?.error?.error?.message ?? 'No se pudo cargar el libro';
      },
    });
  }

  private epubUrl(libro: ILibro): string {
    if (libro.libr_urlEpub) return libro.libr_urlEpub;
    if (libro.libr_formato === 'epub' && libro.libr_urlFile) {
      return libro.libr_urlFile;
    }
    return '';
  }

  private pdfUrl(libro: ILibro): string {
    if (libro.libr_formato === 'pdf' && libro.libr_urlFile) {
      return libro.libr_urlFile;
    }
    if (
      libro.libr_urlFile &&
      !/\.epub([?#]|$)/i.test(libro.libr_urlFile)
    ) {
      return libro.libr_urlFile;
    }
    return '';
  }

  switchMode(mode: ReaderMode): void {
    if (!this.libro || mode === this.readerMode) return;
    if (!this.availableModes.includes(mode)) return;

    this.panel = null;
    const selectionWindow = this.pendingSelection?.contentsWindow;
    this.pendingSelection = null;
    this.clearSelectionInWindow(selectionWindow);
    this.searchResults = [];
    this.searchDone = false;
    this.searching = false;
    this.toc = [];
    this.errorMessage = '';
    this.progress = 0;
    this.pdfPage = 1;
    this.pdfTotalPages = 0;
    this.currentCfi = null;
    this.currentHref = null;
    this.lastSavedCfi = null;

    this.destroyReader();
    this.readerMode = mode;
    this.loading = true;

    const libro = this.libro;
    if (mode === 'epub') {
      const url = this.epubUrl(libro);
      if (url) setTimeout(() => void this.openEpub(url), 0);
    } else {
      const url = this.pdfUrl(libro);
      if (url) setTimeout(() => void this.openPdf(url), 0);
    }
  }

  private async openEpub(url: string): Promise<void> {
    try {
      const book = ePub(url);
      this.book = book;
      const rendition = book.renderTo(this.viewerRef.nativeElement, {
        width: '100%',
        height: '100%',
        spread: 'auto',
        flow: 'paginated',
        allowScriptedContent: false,
      });
      this.rendition = rendition;

      this.registerThemes(rendition);
      rendition.on('relocated', (location: unknown) =>
        this.onRelocated(location),
      );
      rendition.on('selected', (cfiRange: string, contents: unknown) =>
        this.onSelected(cfiRange, contents),
      );

      book.loaded.navigation
        .then((navigation) => {
          this.toc = this.flattenToc(navigation.toc ?? []);
        })
        .catch(() => {
          this.toc = [];
        });

      const saved = this.readLocalProgress();
      let initialCfi = saved?.cfi ?? null;

      if (this.loggedIn) {
        try {
          const response = await firstValueFrom(
            this.readerService.getProgreso(this.id),
          );
          const remote = response.data;
          if (remote?.cfi) {
            initialCfi = remote.cfi;
            this.lastSavedCfi = remote.cfi;
          }
          if (typeof remote?.porcentaje === 'number') {
            this.progress = remote.porcentaje;
          }
        } catch {
          // fall back to local progress
        }
      }

      if (initialCfi) {
        await rendition.display(initialCfi).catch(() => rendition.display());
      } else {
        await rendition.display();
      }

      if (this.loggedIn) {
        await this.loadAnnotations();
        this.loadMarcadores();
      }

      this.loading = false;
    } catch (error) {
      this.loading = false;
      this.errorMessage =
        'No se pudo abrir el EPUB. El archivo puede estar dañado o protegido.';
      console.error('EPUB error', error);
    }
  }

  private async openPdf(url: string): Promise<void> {
    try {
      const loadingTask = pdfjsLib.getDocument({ url });
      const doc = await loadingTask.promise;
      this.pdfDoc = doc;
      this.pdfTotalPages = doc.numPages;

      let savedPage = 1;
      try {
        const raw = localStorage.getItem(`reader_pdf_page_${this.id}`);
        if (raw) {
          const parsed = Number(raw);
          if (Number.isInteger(parsed) && parsed >= 1 && parsed <= doc.numPages) {
            savedPage = parsed;
          }
        }
      } catch {
        savedPage = 1;
      }

      this.pdfPage = savedPage;
      this.updatePdfProgress();
      this.loading = false;
      await this.renderPdfPage(this.pdfPage);
    } catch (error) {
      this.loading = false;
      this.errorMessage =
        'No se pudo abrir el PDF. El archivo puede estar dañado o no estar disponible.';
      console.error('PDF error', error);
    }
  }

  private updatePdfProgress(): void {
    this.progress = this.pdfTotalPages
      ? Math.max(0, Math.min(100, Math.round((this.pdfPage / this.pdfTotalPages) * 100)))
      : 0;
  }

  private async renderPdfPage(pageNumber: number): Promise<void> {
    if (!this.pdfDoc) return;
    const target = Math.min(
      this.pdfTotalPages,
      Math.max(1, pageNumber),
    );
    if (target === this.pdfPage && this.pdfRendering) return;

    this.pdfPage = target;
    this.pendingSelection = null;

    try {
      if (this.pdfRenderTask) {
        try {
          this.pdfRenderTask.cancel();
        } catch {
          // ignore
        }
        this.pdfRenderTask = null;
      }

      this.pdfRendering = true;
      const page = await this.pdfDoc.getPage(target);
      const canvas = this.pdfCanvasRef?.nativeElement;
      if (!canvas) {
        this.pdfRendering = false;
        return;
      }

      const containerWidth =
        this.viewerRef.nativeElement.clientWidth || 900;
      const baseViewport = page.getViewport({ scale: 1 });
      const fitScale = Math.min(
        1.6,
        Math.max(0.25, (containerWidth - 32) / baseViewport.width),
      );
      const viewport = page.getViewport({
        scale: fitScale * this.pdfZoom,
      });

      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      const context = canvas.getContext('2d');
      if (!context) {
        this.pdfRendering = false;
        return;
      }

      const renderTask = page.render({ canvasContext: context, viewport });
      this.pdfRenderTask = renderTask;
      await renderTask.promise;
      this.pdfRenderTask = null;
      this.pdfRendering = false;

      this.updatePdfProgress();
      try {
        localStorage.setItem(
          `reader_pdf_page_${this.id}`,
          String(this.pdfPage),
        );
      } catch {
        // ignore storage errors
      }
    } catch (error) {
      const name = (error as { name?: string })?.name;
      if (name !== 'RenderingCancelledException') {
        console.error('PDF render error', error);
      }
      this.pdfRendering = false;
    }
  }

  zoomIn(): void {
    this.pdfZoom = Math.min(2.5, Number((this.pdfZoom + 0.15).toFixed(2)));
    void this.renderPdfPage(this.pdfPage);
  }

  zoomOut(): void {
    this.pdfZoom = Math.max(0.5, Number((this.pdfZoom - 0.15).toFixed(2)));
    void this.renderPdfPage(this.pdfPage);
  }

  private registerThemes(rendition: Rendition): void {
    rendition.themes.register({
      light: {
        body: { color: '#1B1C1A', background: '#FAF9F5' },
        a: { color: '#5E0C1D' },
      },
      sepia: {
        body: { color: '#3E2F1C', background: '#F4ECD8' },
        a: { color: '#7C2432' },
      },
      dark: {
        body: { color: '#E3E2DF', background: '#121412' },
        a: { color: '#FFB2B8' },
      },
    });
    rendition.themes.default({
      '::selection': {
        background: 'rgba(94, 12, 29, 0.28)',
        color: 'inherit',
      },
      body: {
        'line-height': '1.6',
        'overflow-wrap': 'break-word',
      },
      img: {
        'max-width': '100%',
        height: 'auto',
      },
      svg: {
        'max-width': '100%',
        height: 'auto',
      },
      table: {
        'max-width': '100%',
      },
      figcaption: {
        'font-size': '0.9em',
        'text-align': 'center',
      },
    });
    rendition.themes.select(this.theme);
    rendition.themes.fontSize(`${this.fontSize}%`);
  }

  private flattenToc(items: NavItem[], depth = 0): TocEntry[] {
    const entries: TocEntry[] = [];
    for (const item of items) {
      entries.push({
        label: (item.label ?? '').trim() || 'Sin título',
        href: item.href,
        depth,
      });
      if (item.subitems?.length) {
        entries.push(...this.flattenToc(item.subitems, depth + 1));
      }
    }
    return entries;
  }

  private onRelocated(location: unknown): void {
    const loc = location as {
      start?: { cfi?: string; percentage?: number; href?: string };
    };
    const percentage = loc?.start?.percentage;
    if (typeof percentage === 'number' && !Number.isNaN(percentage)) {
      this.progress = Math.max(0, Math.min(100, Math.round(percentage * 100)));
    }
    if (loc?.start?.href) {
      this.currentHref = loc.start.href;
    }
    const cfi = loc?.start?.cfi;
    if (cfi) {
      this.currentCfi = cfi;
      this.scheduleSaveProgress();
    }
  }

  private progressKey(): string {
    return `reader_progress_${this.id}`;
  }

  private readLocalProgress(): LocalProgress | null {
    try {
      const raw = localStorage.getItem(this.progressKey());
      if (!raw) return null;
      const parsed = JSON.parse(raw) as LocalProgress;
      if (typeof parsed.percentage === 'number') {
        this.progress = parsed.percentage;
      }
      return parsed;
    } catch {
      return null;
    }
  }

  private scheduleSaveProgress(): void {
    if (this.saveTimer) {
      clearTimeout(this.saveTimer);
    }
    this.saveTimer = setTimeout(() => {
      if (!this.currentCfi) return;
      const cfi = this.currentCfi;
      const porcentaje = this.progress;
      try {
        localStorage.setItem(
          this.progressKey(),
          JSON.stringify({ cfi, percentage: porcentaje }),
        );
      } catch {
        // ignore storage errors
      }

      if (this.loggedIn && cfi !== this.lastSavedCfi) {
        this.lastSavedCfi = cfi;
        this.readerService
          .saveProgreso(this.id, { cfi, porcentaje })
          .subscribe({
            error: () => {
              this.lastSavedCfi = null;
            },
          });
      }
    }, 600);
  }

  private async loadAnnotations(): Promise<void> {
    try {
      const response = await firstValueFrom(
        this.readerService.getAnotaciones(this.id),
      );
      this.anotaciones = response.data ?? [];
      this.anotaciones.forEach((anotacion) => this.drawAnnotation(anotacion));
    } catch {
      this.anotaciones = [];
    }
  }

  private loadMarcadores(): void {
    this.readerService.getMarcadores(this.id).subscribe({
      next: (response) => {
        this.marcadores = response.data ?? [];
      },
      error: () => {
        this.marcadores = [];
      },
    });
  }

  colorValue(color: string): string {
    return (
      HIGHLIGHT_COLORS.find((item) => item.name === color)?.value ?? '#FDE68A'
    );
  }

  private drawAnnotation(anotacion: LibroAnotacion): void {
    if (!this.rendition) return;
    this.rendition.annotations.highlight(
      anotacion.cfi_range,
      { id: anotacion.ano_codigo },
      undefined,
      'epubjs-hl',
      {
        fill: this.colorValue(anotacion.color),
        'fill-opacity': '0.35',
        'mix-blend-mode': 'multiply',
      },
    );
  }

  private clearSelectionInWindow(win?: Window): void {
    if (!win) return;
    try {
      win.getSelection()?.removeAllRanges();
    } catch {
      // iframe already destroyed
    }
  }

  private onSelected(cfiRange: string, contents: unknown): void {
    if (!this.loggedIn) {
      this.showToast('Iniciá sesión para guardar resaltados y notas');
      return;
    }

    let texto = '';
    let iframeWindow: Window | undefined;
    try {
      iframeWindow = (contents as { window?: Window }).window;
      const selection = iframeWindow?.getSelection();
      texto = selection?.toString() ?? '';
    } catch {
      texto = '';
    }

    if (!texto.trim()) {
      if (this.pendingSelection) {
        this.pendingSelection = null;
      }
      return;
    }

    this.pendingSelection = {
      cfiRange,
      texto: texto.trim(),
      color: 'yellow',
      nota: '',
      contentsWindow: iframeWindow,
    };
  }

  setSelectionColor(color: AnnotationColor): void {
    if (this.pendingSelection) {
      this.pendingSelection.color = color;
    }
  }

  cancelSelection(): void {
    const sel = this.pendingSelection;
    this.pendingSelection = null;
    this.clearSelectionInWindow(sel?.contentsWindow);
  }

  saveSelection(): void {
    if (!this.pendingSelection || this.savingSelection) return;
    this.savingSelection = true;
    const sel = this.pendingSelection;

    this.readerService
      .addAnotacion(this.id, {
        cfi_range: sel.cfiRange,
        texto: sel.texto || undefined,
        color: sel.color,
        nota: sel.nota.trim() || undefined,
      })
      .subscribe({
        next: (response) => {
          this.savingSelection = false;
          this.anotaciones = [...this.anotaciones, response.data];
          this.drawAnnotation(response.data);
          this.pendingSelection = null;
          this.clearSelectionInWindow(sel.contentsWindow);
          this.showToast('Resaltado guardado');
        },
        error: (error) => {
          this.savingSelection = false;
          this.showToast(
            error?.error?.error?.message ?? 'No se pudo guardar la anotación',
          );
        },
      });
  }

  removeAnnotation(anotacion: LibroAnotacion): void {
    this.readerService
      .deleteAnotacion(this.id, anotacion.ano_codigo)
      .subscribe({
        next: () => {
          this.anotaciones = this.anotaciones.filter(
            (item) => item.ano_codigo !== anotacion.ano_codigo,
          );
          try {
            this.rendition?.annotations.remove(anotacion.cfi_range, 'highlight');
          } catch {
            // ignore
          }
          this.showToast('Anotación eliminada');
        },
        error: (error) => {
          this.showToast(
            error?.error?.error?.message ?? 'No se pudo eliminar la anotación',
          );
        },
      });
  }

  addBookmark(): void {
    if (!this.loggedIn) {
      this.showToast('Iniciá sesión para guardar marcadores');
      return;
    }
    if (!this.currentCfi) {
      this.showToast('Todavía no hay una posición de lectura');
      return;
    }
    if (this.savingMarker) return;

    const chapter = this.toc.find(
      (entry) =>
        entry.href === this.currentHref ||
        (this.currentHref &&
          entry.href.split('#')[0] === this.currentHref.split('#')[0]),
    );
    const etiqueta =
      chapter?.label ?? `Marcador ${this.marcadores.length + 1}`;

    this.savingMarker = true;
    this.readerService
      .addMarcador(this.id, { cfi: this.currentCfi, etiqueta })
      .subscribe({
        next: (response) => {
          this.savingMarker = false;
          this.marcadores = [response.data, ...this.marcadores];
          this.showToast('Marcador guardado');
        },
        error: (error) => {
          this.savingMarker = false;
          this.showToast(
            error?.error?.error?.message ?? 'No se pudo guardar el marcador',
          );
        },
      });
  }

  removeBookmark(marcador: LibroMarcador): void {
    this.readerService
      .deleteMarcador(this.id, marcador.mar_codigo)
      .subscribe({
        next: () => {
          this.marcadores = this.marcadores.filter(
            (item) => item.mar_codigo !== marcador.mar_codigo,
          );
          this.showToast('Marcador eliminado');
        },
        error: (error) => {
          this.showToast(
            error?.error?.error?.message ?? 'No se pudo eliminar el marcador',
          );
        },
      });
  }

  goToCfi(cfi: string): void {
    this.rendition?.display(cfi).catch(() => undefined);
    this.panel = null;
  }

  nextPage(): void {
    if (this.readerMode === 'pdf') {
      if (this.pdfPage < this.pdfTotalPages) {
        void this.renderPdfPage(this.pdfPage + 1);
      }
      return;
    }
    this.rendition?.next().catch(() => undefined);
  }

  prevPage(): void {
    if (this.readerMode === 'pdf') {
      if (this.pdfPage > 1) {
        void this.renderPdfPage(this.pdfPage - 1);
      }
      return;
    }
    this.rendition?.prev().catch(() => undefined);
  }

  togglePanel(panel: Exclude<ReaderPanel, null>): void {
    this.panel = this.panel === panel ? null : panel;
  }

  goToToc(entry: TocEntry): void {
    this.rendition?.display(entry.href).catch(() => undefined);
    this.panel = null;
  }

  goToSearchResult(result: SearchResult): void {
    this.rendition?.display(result.cfi).catch(() => undefined);
    this.panel = null;
  }

  toggleAppTheme(): void {
    this.themeService.toggle();
    this.theme = this.themeService.isDark() ? 'dark' : 'light';
    try {
      localStorage.setItem('reader_theme', this.theme);
    } catch {
      // ignore storage errors
    }
    this.rendition?.themes.select(this.theme);
  }

  cycleTheme(): void {
    const nextIndex = (THEMES.indexOf(this.theme) + 1) % THEMES.length;
    this.theme = THEMES[nextIndex];
    this.themeService.set(this.theme === 'dark' ? 'dark' : 'light');
    try {
      localStorage.setItem('reader_theme', this.theme);
    } catch {
      // ignore storage errors
    }
    this.rendition?.themes.select(this.theme);
  }

  changeFontSize(delta: number): void {
    const next = Math.min(
      MAX_FONT_SIZE,
      Math.max(MIN_FONT_SIZE, this.fontSize + delta),
    );
    if (next === this.fontSize) return;
    this.fontSize = next;
    try {
      localStorage.setItem('reader_font_size', String(this.fontSize));
    } catch {
      // ignore storage errors
    }
    this.rendition?.themes.fontSize(`${this.fontSize}%`);
  }

  runSearch(): void {
    const query = this.searchTerm.trim();
    if (!query || !this.book || this.searching) return;

    this.searching = true;
    this.searchDone = false;
    this.searchResults = [];

    const book = this.book;
    const spine = book.spine as unknown as {
      spineItems?: Array<{
        document?: Document;
        load: (request: unknown) => Promise<unknown>;
        search: (query: string) => Array<{ cfi: string; excerpt: string }>;
        unload: () => void;
      }>;
    };
    const sections = spine.spineItems ?? [];
    const results: SearchResult[] = [];
    const MAX_RESULTS = 100;

    const processSection = (index: number): void => {
      if (index >= sections.length || results.length >= MAX_RESULTS) {
        this.searching = false;
        this.searchDone = true;
        this.searchResults = results;
        return;
      }

      const section = sections[index];
      const wasLoaded = !!section.document;

      const collect = (): void => {
        try {
          const matches = section.search(query) ?? [];
          for (const match of matches) {
            if (results.length >= MAX_RESULTS) break;
            results.push({ cfi: match.cfi, excerpt: match.excerpt });
          }
        } catch {
          // skip unreadable section
        }
        if (!wasLoaded) {
          try {
            section.unload();
          } catch {
            // ignore
          }
        }
        processSection(index + 1);
      };

      if (wasLoaded) {
        collect();
      } else {
        section
          .load(book.load.bind(book))
          .then(collect)
          .catch(() => processSection(index + 1));
      }
    };

    processSection(0);
  }

  goToCatalog(): void {
    this.router.navigate(['/books']);
  }

  get autorNames(): string {
    return (
      (this.libro?.autores ?? [])
        .map((autor) => autor.aut_nombre)
        .join(', ') || ''
    );
  }

  get themeIcon(): string {
    if (this.theme === 'dark') return 'dark_mode';
    if (this.theme === 'sepia') return 'wb_sunny';
    return 'light_mode';
  }

  get themeLabel(): string {
    if (this.theme === 'dark') return 'Tema oscuro';
    if (this.theme === 'sepia') return 'Tema sepia';
    return 'Tema claro';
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

  private destroyReader(): void {
    try {
      this.rendition?.destroy();
    } catch {
      // ignore
    }
    try {
      this.book?.destroy();
    } catch {
      // ignore
    }
    try {
      this.pdfRenderTask?.cancel();
    } catch {
      // ignore
    }
    try {
      void this.pdfDoc?.destroy();
    } catch {
      // ignore
    }
    this.rendition = null;
    this.book = null;
    this.pdfDoc = null;
  }
}
