export interface LibroProgreso {
  usu_codigo?: number;
  libr_codigo?: number;
  cfi: string;
  porcentaje: number;
  actualizado_en?: string;
}

export interface LibroMarcador {
  mar_codigo: number;
  usu_codigo?: number;
  libr_codigo: number;
  cfi: string;
  etiqueta: string | null;
  creado_en: string;
}

export interface LibroAnotacion {
  ano_codigo: number;
  usu_codigo?: number;
  libr_codigo: number;
  cfi_range: string;
  texto: string | null;
  color: string;
  nota: string | null;
  creado_en: string;
}

export type AnnotationColor = 'yellow' | 'green' | 'blue' | 'pink';
