package com.orvalho.catalog.professional;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface ProfessionalRepository extends JpaRepository<Professional, Long> {

    @Query("""
            select p from Professional p
            where (lower(p.name) like lower(concat('%', :search, '%'))
                   or lower(p.email) like lower(concat('%', :search, '%'))
                   or lower(p.specialty) like lower(concat('%', :search, '%')))
              and (:active is null or p.active = :active)
            """)
    Page<Professional> search(@Param("search") String search, @Param("active") Boolean active, Pageable pageable);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCaseAndIdNot(String email, Long id);
}
