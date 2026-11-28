export interface Testimonial {
  quote: string;
  name: string;
  attribution: string;
}

// Add only statements approved for publication. Keep authorization records private.
export const testimonials: Testimonial[] = [];
