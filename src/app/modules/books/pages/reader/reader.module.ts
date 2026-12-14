import { NgModule } from '@angular/core';
import { CommonModule } from '@angular/common';
import { SharedModule } from 'src/shared/shared.module';
import { BookReaderComponent } from './reader.component';
import { ReaderRoutes } from './reader.routing';

@NgModule({
  imports: [CommonModule, SharedModule, ReaderRoutes],
  declarations: [BookReaderComponent],
})
export class ReaderModule {}
