import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { BooksComponent } from './books.component';
import { BooksRoutes } from './books.routing';
import { SharedModule } from 'src/shared/shared.module';

@NgModule({
  imports: [CommonModule, BooksRoutes, SharedModule],
  declarations: [BooksComponent],
})
export class BooksModule {}
