"use client";

import { motion, type Variants } from "motion/react";
import Heading from "./heading";
import Container from "./container";
import TrackerBentoGrid from "@/components/ui/tracker-bento-grid";

export default function TrackerBento() {
  const containerVariants: Variants = {
    hidden: { opacity: 0 },
    visible: {
      opacity: 1,
      transition: {
        staggerChildren: 0.1,
        delayChildren: 0.2,
      },
    },
  };

  const itemVariants: Variants = {
    hidden: { opacity: 0, y: 16 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.8, ease: [0.2, 0, 0, 1] },
    },
  };

  return (
    <section
      id="how"
      className="py-24 md:py-32 relative overflow-hidden bg-[#101010] font-mono"
    >
      <div className="hidden lg:block absolute top-0 left-0 w-full border-t border-white/5" />

      <Container className="relative z-10 mx-auto">
        <motion.div
          className="mb-12 flex flex-col items-start md:items-center text-left md:text-center"
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-100px" }}
        >
          <motion.div
            variants={itemVariants}
            className="inline-flex items-center text-xs font-bold text-primary mb-8 tracking-widest uppercase"
          >
            <span className="mr-3 opacity-70">{"//"}</span>
            HOW IT WORKS
          </motion.div>
          <motion.div variants={itemVariants}>
            <Heading as="h2" variant="big" className="text-balance text-foreground font-sans">
              From post to signup, <span className="text-primary">in one list</span>
            </Heading>
          </motion.div>
          <motion.p
            variants={itemVariants}
            className="mt-6 text-sm text-white/50 text-pretty max-w-2xl font-mono uppercase tracking-widest"
          >
            Post it. Someone clicks. They sign up. You see the post it came
            from. That is the whole product.
          </motion.p>
        </motion.div>

        <motion.div
          variants={containerVariants}
          initial="hidden"
          whileInView="visible"
          viewport={{ once: true, margin: "-50px" }}
        >
          <motion.div variants={itemVariants}>
            <TrackerBentoGrid />
          </motion.div>
        </motion.div>
      </Container>
    </section>
  );
}
