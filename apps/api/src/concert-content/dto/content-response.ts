import type {
  ConcertModel,
  VenueModel,
  PerformanceDayModel,
  TicketModel,
  InfoSectionModel,
  InfoItemModel,
} from '../../generated/prisma/models.js';

export interface ConcertResponse {
  titleKo: string;
  titleEn: string;
  subtitle: string | null;
  startDate: string;
  endDate: string;
  showTime: string;
  posterImageUrl: string | null;
  posterVideoUrl: string | null;
  /** 홍보 영상 링크 2개(공개 '홍보 영상' 페이지). 비어 있으면 공개 사이트가 'Coming Soon!' 빈 칸을 보여 준다 */
  promoVideo1Url: string | null;
  promoVideo2Url: string | null;
  venue: { id: string; name: string; address: string };
  updatedAt: string;
}
export interface VenueResponse {
  id: string;
  name: string;
  address: string;
  addressDetail: string | null;
  latitude: number;
  longitude: number;
  naverMapUrl: string | null;
  websiteUrl: string | null;
  updatedAt: string;
}
export interface PerformanceDayResponse {
  dayKey: string;
  dayLabel: string;
  dateLabel: string;
  bookingUrl: string | null;
  lineupOverride: string | null;
  timetableImageUrl: string | null;
  autoLineup: string[];
  updatedAt: string;
}
export interface TicketResponse {
  frontImageUrl: string | null;
  backImageUrl: string | null;
  description: string | null;
  updatedAt: string;
}
export interface InfoSectionResponse {
  id: string;
  title: string;
  items: { id: string; content: string }[];
}

export function toConcertResponse(
  row: ConcertModel & { venue: VenueModel },
): ConcertResponse {
  return {
    titleKo: row.titleKo,
    titleEn: row.titleEn,
    subtitle: row.subtitle,
    startDate: row.startDate.toISOString().slice(0, 10),
    endDate: row.endDate.toISOString().slice(0, 10),
    showTime: row.showTime,
    posterImageUrl: row.posterImageUrl,
    posterVideoUrl: row.posterVideoUrl,
    promoVideo1Url: row.promoVideo1Url,
    promoVideo2Url: row.promoVideo2Url,
    venue: {
      id: row.venue.id.toString(),
      name: row.venue.name,
      address: row.venue.address,
    },
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toVenueResponse(row: VenueModel): VenueResponse {
  return {
    id: row.id.toString(),
    name: row.name,
    address: row.address,
    addressDetail: row.addressDetail,
    latitude: row.latitude.toNumber(),
    longitude: row.longitude.toNumber(),
    naverMapUrl: row.naverMapUrl,
    websiteUrl: row.websiteUrl,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toPerformanceDayResponse(
  row: PerformanceDayModel,
  autoLineup: string[],
): PerformanceDayResponse {
  return {
    dayKey: row.dayKey,
    dayLabel: row.dayLabel,
    dateLabel: row.dateLabel,
    bookingUrl: row.bookingUrl,
    lineupOverride: row.lineupOverride,
    timetableImageUrl: row.timetableImageUrl,
    autoLineup,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toTicketResponse(row: TicketModel): TicketResponse {
  return {
    frontImageUrl: row.frontImageUrl,
    backImageUrl: row.backImageUrl,
    description: row.description,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toInfoSectionResponse(
  row: InfoSectionModel & { items: InfoItemModel[] },
): InfoSectionResponse {
  return {
    id: row.id.toString(),
    title: row.title,
    items: row.items.map((item) => ({
      id: item.id.toString(),
      content: item.content,
    })),
  };
}
