import { Routes, RouterModule } from '@angular/router';
import { BookReaderComponent } from './reader.component';

const routes: Routes = [
  {
    path: '',
    component: BookReaderComponent,
  },
];

export const ReaderRoutes = RouterModule.forChild(routes);
