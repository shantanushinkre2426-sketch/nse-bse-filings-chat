import { redirect } from 'next/navigation';

/** The terminal is the product; the root path is just a doorway. */
export default function RootPage() {
  redirect('/terminal');
}
