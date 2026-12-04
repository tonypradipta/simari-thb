import { ReviewDetailView } from '@/components/admin/reviews-view'

export const metadata = { title: 'Detail Pemeriksaan Laporan' }

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return <ReviewDetailView id={id} />
}
