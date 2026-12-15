import { Component, HostListener, OnDestroy, OnInit } from '@angular/core';
import { Router } from '@angular/router';
import {
  ConversionStatus,
  ILibro,
} from 'src/shared/interfaces/libro.interface';
import { AlertService } from 'src/shared/services/alert.service';
import { AuthService } from 'src/shared/services/auth.service';
import { BibliotecaService } from 'src/shared/services/biblioteca.service';
import { LibroService } from 'src/shared/services/libro.service';
import { ThemeService } from 'src/shared/services/theme.service';

type NavTab = 'catalogo' | 'favoritos' | 'listas';
type QuickFilter = 'all' | 'reading' | 'downloaded';

interface BookUserState {
  favorite: boolean;
  reading: boolean;
  downloaded: boolean;
  lists: string[];
}

interface CategoryCount {
  name: string;
  count: number;
}

@Component({
  selector: 'app-books',
  templateUrl: './books.component.html',
  styleUrls: ['./books.component.css'],
})
export class BooksComponent implements OnInit, OnDestroy {
  private readonly stateKey = 'biblioteca_user_state';
  private conversionPollTimer: ReturnType<typeof setInterval> | null = null;
  private conversionPollingIds = new Set<number>();
  convertingId: number | null = null;

  allLibros: ILibro[] = [];
  categories: CategoryCount[] = [];
  activeCategory = 'Todas';
  activeNavTab: NavTab = 'catalogo';
  activeQuickFilter: QuickFilter = 'all';
  searchTerm = '';
  page = 1;
  limit = 10;
  loading = false;
  admin = false;
  hasSession = false;
  categoriesExpanded = true;
  drawerOpen = false;
  selectedLibro: ILibro | null = null;
  profileMenuOpen = false;
  toastMessage = '';
  toastVisible = false;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  userState: Record<number, BookUserState> = {};
  readonly listOptions = ['Quiero leer', 'Estudio semanal'];

  constructor(
    private router: Router,
    private authService: AuthService,
    private alertService: AlertService,
    private librosService: LibroService,
    private bibliotecaService: BibliotecaService,
    public readonly themeService: ThemeService,
  ) {
    const user = this.authService.desencriptarUsuario();
    this.admin = !!(user && user.usu_codigo);
    this.hasSession = !!this.authService.getToken();
  }

  ngOnInit(): void {
    this.loadUserState();
    this.loadLibros();
  }

  ngOnDestroy(): void {
    this.stopConversionPolling();
  }

  @HostListener('document:keydown.escape')
  onEscape(): void {
    if (this.drawerOpen) {
      this.closeDrawer();
    }
    this.profileMenuOpen = false;
  }

  private loadUserState(): void {
    try {
      const raw = localStorage.getItem(this.stateKey);
      this.userState = raw ? JSON.parse(raw) : {};
    } catch {
      this.userState = {};
    }
  }

  private persistUserState(): void {
    localStorage.setItem(this.stateKey, JSON.stringify(this.userState));
  }

  stateFor(id: number | undefined): BookUserState {
    const key = id ?? 0;
    if (!this.userState[key]) {
      this.userState[key] = {
        favorite: false,
        reading: false,
        downloaded: false,
        lists: [],
      };
    }
    return this.userState[key];
  }

  loadLibros(): void {
    this.loading = true;
    this.librosService.findAll().subscribe({
      next: (res) => {
        this.allLibros = res.data;
        this.categories = this.buildCategories(res.data);
        this.loading = false;
        this.scheduleConversionPolling();
        if (this.hasSession) {
          this.loadRemoteOrganizacion();
        }
      },
      error: (error) => {
        this.loading = false;
        this.showToast(
          error?.error?.error?.message ?? 'No se pudo cargar el catálogo',
        );
      },
    });
  }

  autorNames(libro: ILibro): string {
    return (
      (libro.autores ?? []).map((autor) => autor.aut_nombre).join(', ') ||
      'Autor desconocido'
    );
  }

  categoriaName(libro: ILibro): string {
    return libro.categoria?.cat_nombre || 'Sin categoría';
  }

  private buildCategories(libros: ILibro[]): CategoryCount[] {
    const counts = new Map<string, number>();
    libros.forEach((libro) => {
      const name = this.categoriaName(libro);
      counts.set(name, (counts.get(name) ?? 0) + 1);
    });
    const sorted = Array.from(counts.entries())
      .sort((a, b) => a[0].localeCompare(b[0], 'es', { sensitivity: 'base' }))
      .map(([name, count]) => ({ name, count }));
    return [{ name: 'Todas', count: libros.length }, ...sorted];
  }

  get filteredLibros(): ILibro[] {
    const q = this.searchTerm.trim().toLowerCase();
    return this.allLibros.filter((libro) => {
      const state = this.stateFor(libro.libr_codigo);
      if (this.activeNavTab === 'favoritos' && !state.favorite) return false;
      if (this.activeNavTab === 'listas' && state.lists.length === 0) return false;
      if (
        this.activeCategory !== 'Todas' &&
        this.categoriaName(libro) !== this.activeCategory
      ) {
        return false;
      }
      if (this.activeQuickFilter === 'reading' && !state.reading) return false;
      if (this.activeQuickFilter === 'downloaded' && !state.downloaded) {
        return false;
      }
      if (q) {
        const searchable = [
          libro.libr_titulo,
          libro.libr_descripcion,
          this.categoriaName(libro),
          this.autorNames(libro),
        ];
        return searchable.some((value) =>
          (value ?? '').toLowerCase().includes(q),
        );
      }
      return true;
    });
  }

  get totalFiltered(): number {
    return this.filteredLibros.length;
  }

  get totalPages(): number {
    return Math.max(1, Math.ceil(this.totalFiltered / this.limit));
  }

  get pages(): number[] {
    return Array.from({ length: this.totalPages }, (_, index) => index + 1);
  }

  get pagedLibros(): ILibro[] {
    const start = (this.page - 1) * this.limit;
    return this.filteredLibros.slice(start, start + this.limit);
  }

  get showingRange(): string {
    if (this.totalFiltered === 0) return '0';
    const start = (this.page - 1) * this.limit + 1;
    const end = Math.min(this.page * this.limit, this.totalFiltered);
    return `${start}–${end}`;
  }

  get catalogHeading(): string {
    if (this.activeNavTab === 'favoritos') return 'Mis Favoritos';
    if (this.activeNavTab === 'listas') return 'Listas de Estudio';
    if (this.activeCategory !== 'Todas') return this.activeCategory;
    return 'Listado de Libros';
  }

  get catalogSubheading(): string {
    if (this.activeNavTab === 'favoritos') {
      return `${this.totalFiltered} libros guardados en favoritos`;
    }
    if (this.activeNavTab === 'listas') {
      return `${this.totalFiltered} libros organizados en listas`;
    }
    if (this.activeCategory !== 'Todas') {
      return `${this.totalFiltered} títulos mostrados en esta categoría`;
    }
    return `Mostrando ${this.showingRange} de ${this.totalFiltered} obras disponibles`;
  }

  get showPagination(): boolean {
    return (
      this.totalFiltered > 0 &&
      this.activeNavTab === 'catalogo' &&
      this.activeCategory === 'Todas' &&
      this.searchTerm.trim() === '' &&
      this.activeQuickFilter === 'all'
    );
  }

  get favoritesCount(): number {
    return this.allLibros.filter(
      (libro) => this.stateFor(libro.libr_codigo).favorite,
    ).length;
  }

  get listsCount(): number {
    return this.allLibros.filter(
      (libro) => this.stateFor(libro.libr_codigo).lists.length > 0,
    ).length;
  }

  get userName(): string {
    const user = this.authService.desencriptarUsuario();
    return user?.usu_username ?? user?.usu_email ?? 'Usuario';
  }

  isFavorite(libro: ILibro): boolean {
    return this.stateFor(libro.libr_codigo).favorite;
  }

  fillStyle(libro: ILibro): string {
    return this.isFavorite(libro) ? "'FILL' 1" : "'FILL' 0";
  }

  isInList(libro: ILibro, listName: string): boolean {
    return this.stateFor(libro.libr_codigo).lists.includes(listName);
  }

  setNavTab(tab: NavTab): void {
    this.activeNavTab = tab;
    this.page = 1;
  }

  setQuickFilter(filter: QuickFilter): void {
    this.activeQuickFilter = filter;
    this.page = 1;
  }

  setActiveCategory(category: string): void {
    this.activeCategory = category;
    this.page = 1;
  }

  onSearchChange(): void {
    this.page = 1;
  }

  onSearchSubmit(event: Event): void {
    event.preventDefault();
    this.page = 1;
  }

  toggleCategories(): void {
    this.categoriesExpanded = !this.categoriesExpanded;
  }

  goToPage(page: number): void {
    if (page < 1 || page > this.totalPages || page === this.page) return;
    this.page = page;
  }

  resetFilters(): void {
    this.activeCategory = 'Todas';
    this.activeNavTab = 'catalogo';
    this.activeQuickFilter = 'all';
    this.searchTerm = '';
    this.page = 1;
  }

  openDrawer(libro: ILibro, event?: Event): void {
    event?.stopPropagation();
    this.selectedLibro = libro;
    this.drawerOpen = true;
  }

  closeDrawer(): void {
    this.drawerOpen = false;
  }

  private loadRemoteOrganizacion(): void {
    this.bibliotecaService.getOrganizacion().subscribe({
      next: (res) => {
        res.data.favoritos.forEach((id) => {
          this.stateFor(id).favorite = true;
        });
        res.data.listas.forEach((lista) => {
          lista.libros.forEach((id) => {
            const state = this.stateFor(id);
            if (!state.lists.includes(lista.lis_nombre)) {
              state.lists = [...state.lists, lista.lis_nombre];
            }
          });
        });
        this.persistUserState();
      },
      error: () => undefined,
    });
  }

  private syncBookOrganization(libro: ILibro): void {
    const id = libro.libr_codigo;
    if (!this.hasSession || !id) return;
    const state = this.stateFor(id);
    this.bibliotecaService
      .saveOrganizacion(id, state.favorite, state.lists)
      .subscribe({ error: () => undefined });
  }

  toggleFavorite(libro: ILibro, event?: Event): void {
    event?.stopPropagation();
    const state = this.stateFor(libro.libr_codigo);
    state.favorite = !state.favorite;
    this.persistUserState();
    this.syncBookOrganization(libro);
    this.showToast(
      state.favorite
        ? `"${libro.libr_titulo}" guardado en Favoritos`
        : `"${libro.libr_titulo}" quitado de Favoritos`,
    );
  }

  toggleList(libro: ILibro, listName: string): void {
    const state = this.stateFor(libro.libr_codigo);
    if (state.lists.includes(listName)) {
      state.lists = state.lists.filter((item) => item !== listName);
      this.showToast(`Quitado de "${listName}"`);
    } else {
      state.lists = [...state.lists, listName];
      this.showToast(`Añadido a "${listName}"`);
    }
    this.persistUserState();
    this.syncBookOrganization(libro);
  }

  getEpubUrl(libro: ILibro): string {
    if (libro.libr_urlEpub) return libro.libr_urlEpub;
    if (libro.libr_formato === 'epub' && libro.libr_urlFile) {
      return libro.libr_urlFile;
    }
    return '';
  }

  isConverting(libro: ILibro): boolean {
    return (
      libro.libr_conversion_estado === 'pendiente' ||
      libro.libr_conversion_estado === 'procesando'
    );
  }

  canConvert(libro: ILibro): boolean {
    return (
      this.admin &&
      libro.libr_formato === 'pdf' &&
      !libro.libr_urlEpub &&
      !this.isConverting(libro)
    );
  }

  canReconvert(libro: ILibro): boolean {
    return (
      this.admin &&
      libro.libr_formato === 'pdf' &&
      !!libro.libr_urlFile &&
      !this.isConverting(libro) &&
      (!!libro.libr_urlEpub || libro.libr_conversion_estado === 'listo')
    );
  }

  conversionLabel(libro: ILibro): string {
    if (this.isConverting(libro)) {
      return libro.libr_conversion_estado === 'pendiente'
        ? 'Conversión a EPUB en cola'
        : 'Convirtiendo a EPUB...';
    }
    if (this.getEpubUrl(libro)) return 'Versión EPUB disponible';
    if (libro.libr_formato !== 'pdf') return '';
    switch (libro.libr_conversion_estado) {
      case 'error':
        return 'Conversión a EPUB fallida';
      case 'listo':
        return 'Versión EPUB disponible';
      default:
        return 'Sin versión EPUB';
    }
  }

  convertToEpub(libro: ILibro, force: boolean = false): void {
    const id = libro.libr_codigo;
    if (!id || this.convertingId === id) return;
    this.convertingId = id;
    this.librosService.convertirLibro(id, force).subscribe({
      next: (res) => {
        this.convertingId = null;
        this.applyConversionStatus(id, res.data);
        this.showToast(
          force
            ? 'Reconversión a EPUB encolada'
            : 'Conversión a EPUB encolada',
        );
        this.scheduleConversionPolling();
      },
      error: (error) => {
        this.convertingId = null;
        this.showToast(
          error?.error?.error?.message ?? 'No se pudo encolar la conversión',
        );
      },
    });
  }

  private applyConversionStatus(id: number, status: ConversionStatus): void {
    const current = this.allLibros.find((item) => item.libr_codigo === id);
    if (!current) return;
    this.replaceLibro({
      ...current,
      libr_conversion_estado:
        status.libr_conversion_estado as ILibro['libr_conversion_estado'],
      libr_conversion_error: status.libr_conversion_error,
      libr_convertido_en: status.libr_convertido_en,
      libr_urlEpub: status.libr_urlEpub,
    });
  }

  private scheduleConversionPolling(): void {
    if (this.conversionPollTimer) {
      clearInterval(this.conversionPollTimer);
      this.conversionPollTimer = null;
    }
    this.conversionPollingIds = new Set(
      this.allLibros
        .filter((libro) => this.isConverting(libro))
        .map((libro) => libro.libr_codigo)
        .filter((id): id is number => typeof id === 'number'),
    );

    if (this.conversionPollingIds.size === 0) return;

    this.conversionPollTimer = setInterval(() => {
      const ids = Array.from(this.conversionPollingIds);
      if (ids.length === 0) {
        this.stopConversionPolling();
        return;
      }

      ids.forEach((id) => {
        this.librosService.getConversionStatus(id).subscribe({
          next: (res) => {
            const libro = this.allLibros.find(
              (item) => item.libr_codigo === id,
            );
            this.applyConversionStatus(id, res.data);
            const estado = res.data.libr_conversion_estado;
            if (estado === 'listo' || estado === 'error') {
              this.conversionPollingIds.delete(id);
              if (estado === 'listo' && libro) {
                this.showToast(
                  `"${libro.libr_titulo}" está listo para leer en EPUB`,
                );
              }
              if (this.conversionPollingIds.size === 0) {
                this.stopConversionPolling();
              }
            }
          },
          error: () => undefined,
        });
      });
    }, 4000);
  }

  private stopConversionPolling(): void {
    if (this.conversionPollTimer) {
      clearInterval(this.conversionPollTimer);
      this.conversionPollTimer = null;
    }
    this.conversionPollingIds.clear();
  }

  hasPdf(libro: ILibro): boolean {
    if (libro.libr_formato === 'pdf' && libro.libr_urlFile) return true;
    return (
      !!libro.libr_urlFile && !/\.epub([?#]|$)/i.test(libro.libr_urlFile)
    );
  }

  readOnline(libro: ILibro, format?: 'epub' | 'pdf'): void {
    if (!libro.libr_urlFile) {
      this.showToast('Este libro no tiene archivo disponible');
      return;
    }

    const payload = {
      libr_titulo: libro.libr_titulo,
      libr_descripcion: libro.libr_descripcion,
      libr_urlImagen: libro.libr_urlImagen,
      libr_urlFile: libro.libr_urlFile,
      libr_cat_codigo:
        libro.libr_cat_codigo ?? libro.categoria?.cat_codigo ?? 0,
      autores: (libro.autores ?? []).map((autor) => autor.aut_codigo),
      libr_estado: libro.libr_estado,
      libr_cantidad_vistas: (libro.libr_cantidad_vistas ?? 0) + 1,
    };

    this.librosService.update(libro.libr_codigo!, payload).subscribe({
      next: (res) => {
        this.replaceLibro(res.data);
        const state = this.stateFor(libro.libr_codigo);
        state.reading = true;
        this.persistUserState();
      },
      error: () => undefined,
    });

    this.showToast(
      format === 'pdf'
        ? `Abriendo PDF de "${libro.libr_titulo}"`
        : `Abriendo lector para "${libro.libr_titulo}"`,
    );
    this.router.navigate(
      ['/books', libro.libr_codigo, 'read'],
      format ? { queryParams: { format } } : undefined,
    );
  }

  downloadBook(libro: ILibro): void {
    if (!libro.libr_urlFile) {
      this.showToast('Este libro no tiene archivo disponible');
      return;
    }
    const state = this.stateFor(libro.libr_codigo);
    state.downloaded = true;
    this.persistUserState();
    this.showToast(`Descargando "${libro.libr_titulo}"`);
    window.open(libro.libr_urlFile, '_blank');
  }

  private replaceLibro(updated: ILibro): void {
    this.allLibros = this.allLibros.map((item) =>
      item.libr_codigo === updated.libr_codigo ? updated : item,
    );
    if (this.selectedLibro?.libr_codigo === updated.libr_codigo) {
      this.selectedLibro = updated;
    }
  }

  goToCreate(): void {
    this.router.navigateByUrl('books/0/edit');
  }

  editBook(libro: ILibro): void {
    this.closeDrawer();
    this.router.navigateByUrl(`books/${libro.libr_codigo}/edit`);
  }

  deleteBook(libro: ILibro): void {
    const id = libro.libr_codigo;
    if (!id) return;
    this.alertService.confirmDelete(() => {
      this.librosService.remove(id).subscribe({
        next: () => {
          this.allLibros = this.allLibros.filter(
            (item) => item.libr_codigo !== id,
          );
          this.categories = this.buildCategories(this.allLibros);
          if (this.selectedLibro?.libr_codigo === id) {
            this.closeDrawer();
          }
          this.showToast('Libro eliminado');
        },
        error: (error) => {
          this.showToast(
            error?.error?.error?.message ?? 'No se pudo eliminar el libro',
          );
        },
      });
    });
  }

  toggleTheme(): void {
    this.themeService.toggle();
  }

  toggleProfileMenu(): void {
    if (!this.admin) {
      this.router.navigate(['/auth']);
      return;
    }
    this.profileMenuOpen = !this.profileMenuOpen;
  }

  logout(): void {
    this.profileMenuOpen = false;
    this.admin = false;
    this.authService.logout();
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
