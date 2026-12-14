export interface ICategoria {
  cat_codigo: number;
  cat_nombre: string;
  cat_estado?: boolean;
}

export interface IAutor {
  aut_codigo: number;
  aut_nombre: string;
  aut_estado?: boolean;
}

export interface ILibro {
  libr_codigo?: number;
  libr_titulo: string;
  libr_descripcion?: string | null;
  libr_urlImagen: string;
  libr_urlFile: string;
  libr_formato?: 'pdf' | 'epub';
  libr_urlEpub?: string | null;
  libr_cat_codigo?: number | null;
  categoria?: ICategoria | null;
  autores?: IAutor[];
  libr_estado?: boolean;
  libr_cantidad_vistas?: number;
  libr_conversion_estado?: 'none' | 'pendiente' | 'procesando' | 'listo' | 'error';
  libr_conversion_error?: string | null;
  libr_convertido_en?: string | null;
  libr_conversion_intentos?: number;
  selected?: any;
}

export interface ConversionStatus {
  libr_codigo: number;
  libr_conversion_estado: string;
  libr_conversion_error: string | null;
  libr_convertido_en: string | null;
  libr_urlEpub: string | null;
}

export interface LibroPayload {
  libr_titulo: string;
  libr_descripcion?: string | null;
  libr_urlImagen: string;
  libr_urlFile: string;
  libr_formato?: 'pdf' | 'epub';
  libr_urlEpub?: string | null;
  libr_cat_codigo: number;
  autores: number[];
  libr_estado?: boolean;
  libr_cantidad_vistas?: number;
}
