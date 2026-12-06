package com.lotegrid;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.scheduling.annotation.EnableScheduling;

@SpringBootApplication
@EnableScheduling
public class LoteGridApplication {

    public static void main(String[] args) {
        SpringApplication.run(LoteGridApplication.class, args);
    }
}
