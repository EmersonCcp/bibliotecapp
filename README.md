# Bibliotecapp

Frontend Angular 16 del catálogo y lector de libros. La documentación completa del flujo de lectura, variables de entorno, almacenamiento y worker de conversión está en `../bibliotecapp-server/README.md`.

## Rutas principales

- `/books`: catálogo con filtros, favoritos/listas (persistidos en backend si hay sesión) y estados de conversión.
- `/auth`: login.
- `/books/:id/edit` y `/books/0/edit`: formulario de libro con subida de archivos/portada y estado de conversión EPUB.
- `/books/:id/read`: lector; usa `epub.js` si hay EPUB (temas, TOC, búsqueda, progreso CFI, marcadores y anotaciones con CFI) o `pdf.js` para PDFs (paginado, zoom y progreso local).

## Tests

```bash
ng test --watch=false --browsers=ChromeHeadless
```

## Angular CLI

This project was generated with [Angular CLI](https://github.com/angular/angular-cli) version 16.0.0.

## Development server

Run `ng serve` for a dev server. Navigate to `http://localhost:4200/`. The application will automatically reload if you change any of the source files.

## Code scaffolding

Run `ng generate component component-name` to generate a new component. You can also use `ng generate directive|pipe|service|class|guard|interface|enum|module`.

## Build

Run `ng build` to build the project. The build artifacts will be stored in the `dist/` directory.

## Running unit tests

Run `ng test` to execute the unit tests via [Karma](https://karma-runner.github.io).

## Running end-to-end tests

Run `ng e2e` to execute the end-to-end tests via a platform of your choice. To use this command, you need to first add a package that implements end-to-end testing capabilities.

## Further help

To get more help on the Angular CLI use `ng help` or go check out the [Angular CLI Overview and Command Reference](https://angular.io/cli) page.
