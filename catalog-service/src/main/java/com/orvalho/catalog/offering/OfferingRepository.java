package com.orvalho.catalog.offering;

import org.springframework.data.domain.Page;
import org.springframework.data.domain.Pageable;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface OfferingRepository extends JpaRepository<Offering, Long> {

    @Query("""
            select o from Offering o
            where (lower(o.name) like lower(concat('%', :search, '%'))
                   or lower(coalesce(o.description, '')) like lower(concat('%', :search, '%')))
              and (:active is null or o.active = :active)
            """)
    Page<Offering> search(@Param("search") String search, @Param("active") Boolean active, Pageable pageable);

    boolean existsByNameIgnoreCase(String name);

    boolean existsByNameIgnoreCaseAndIdNot(String name, Long id);
}
