"use client";
import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";
import PageHeader from "@/components/layout/PageHeader";
import ArchivedSponsorshipContent from "@/components/sections/sponsorship/ArchivedSponsorshipContent";
import CTASection from "@/components/sections/CTASection";
import { Autoplay, Navigation, Pagination } from "swiper/modules";
import { Swiper, SwiperSlide } from "swiper/react";

const swiperOptions = {
  modules: [Autoplay, Pagination, Navigation],
  slidesPerView: 3,
  spaceBetween: 30,
  autoplay: {
    delay: 3000,
    disableOnInteraction: false,
  },
  loop: true,
  navigation: {
    nextEl: ".owl-next",
    prevEl: ".owl-prev",
  },
  pagination: {
    el: ".swiper-pagination",
    clickable: true,
  },
  breakpoints: {
    320: {
      slidesPerView: 1,
      spaceBetween: 20,
    },
    575: {
      slidesPerView: 2,
      spaceBetween: 20,
    },
    767: {
      slidesPerView: 2,
      spaceBetween: 30,
    },
    991: {
      slidesPerView: 3,
      spaceBetween: 30,
    },
    1199: {
      slidesPerView: 3,
      spaceBetween: 30,
    },
  },
};

const sponsorImages = [
  "https://live.staticflickr.com/65535/53799782744_e5f0e2ba22_c_d.jpg",
  "https://live.staticflickr.com/65535/53799461711_097dea1753_c_d.jpg",
  "https://live.staticflickr.com/65535/53799461481_fa62bd6586_c_d.jpg",
  "https://live.staticflickr.com/65535/53799462836_14bebbe191_c_d.jpg",
  "https://live.staticflickr.com/65535/53799696478_dce254ec4d_c_d.jpg",
  "https://live.staticflickr.com/65535/53798524497_1b90d60ced_c_d.jpg",
  "https://live.staticflickr.com/65535/53799783184_03bca3913b_c_d.jpg",
  "https://live.staticflickr.com/65535/53799696058_f73315dcfb_c_d.jpg",
  "https://live.staticflickr.com/65535/53799782919_5b588a8077_c_d.jpg",
];

interface Venue {
  name: string;
  address?: string;
  mapUrl: string;
  city?: string;
}

interface Event {
  startDay: Date;
  endDay: Date;
}

interface Tickets {
  url: string;
}

interface Config {
  event: Event;
  venue: Venue;
  brochure: string;
  tickets: Tickets;
  showCountdown: boolean;
}

interface SponsorshipClientProps {
  year: string;
  config: Readonly<Config>;
}

export default function SponsorshipClient({ year, config }: Readonly<SponsorshipClientProps>) {
  return (
    <div>
      <PageHeader title="Sponsorship" backgroundImageId={9} breadcrumbText="Sponsorship" />

      <div className="event-sidepage-section-area sp8">
        <div className="container">
          <div className="row">
            <div className="col-lg-10 m-auto">
              <div className="event-side-images">
                <div className="space24" />
                <div className="team-slider-area8">
                  <Swiper {...swiperOptions} className="owl-carousel">
                    {sponsorImages.map((image, index) => (
                      <SwiperSlide key={image}>
                        <div className="img1 image-anime">
                          <img
                            src={image}
                            alt={`DevBcn ${year} - sponsors ${index + 1}`}
                            width="540"
                            height="360"
                            style={{
                              width: "100%",
                              height: "auto",
                              borderRadius: "8px",
                            }}
                          />
                        </div>
                      </SwiperSlide>
                    ))}
                  </Swiper>
                  <div className="owl-nav">
                    <button type="button" className="owl-prev h1p" aria-label="Previous slide">
                      <i className="fa-solid fa-angle-left" />
                    </button>
                    <button type="button" className="owl-next h1n" aria-label="Next slide">
                      <i className="fa-solid fa-angle-right" />
                    </button>
                  </div>
                </div>
                <div className="space32" />
                <ArchivedSponsorshipContent year={year} config={config} />
              </div>
            </div>
          </div>
        </div>
      </div>
      <CTASection
        eventStartDate={config.event.startDay}
        eventEndDate={config.event.endDay}
        eventLocation={config.venue}
        ticketUrl={config.tickets.url}
        showCountdown={config.showCountdown}
      />
    </div>
  );
}
