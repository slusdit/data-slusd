"use client";

// The three rows of filter dropdowns on the grade distribution page.
import type { SessionUser } from "@/auth";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { TERM_ORDER, type GradeFilterKey, type GradeFilters } from "@/lib/gradeDistribution";
import MultiDropdownSelector from "../MultiDropdownSelector";
import type { FilterItem } from "./useGradeDistributionFilters";

type Props = {
  filters: GradeFilters;
  items: Record<GradeFilterKey, FilterItem[]>;
  onChange: (name: GradeFilterKey, values: string[]) => void;
  onReset: () => void;
  /** a term and a school are chosen, so courses and teachers can be listed */
  canPickCourses: boolean;
  disabled: boolean;
  userSchools: SessionUser["UserSchool"];
};

const REQUIRED_OUTLINE = "outline outline-red-600 rounded-md";

export default function GradeDistributionFilterPanel({
  filters,
  items,
  onChange,
  onReset,
  canPickCourses,
  disabled,
  userSchools,
}: Props) {
  const set = (name: GradeFilterKey) => (values: string[]) => onChange(name, values);
  const needsCourseOrTeacher = filters.courses.length === 0 && filters.teachers.length === 0;
  const pickScopeFirst = "Select a term and school first";

  return (
    <Card>
      <CardHeader />
      <CardContent>
        <h1 className="mb-2 -mt-6 font-bold font underline w-full text-center">School Filters</h1>
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 mb-4 items-center">
          <div className="col-span-2">
            <MultiDropdownSelector
              items={items.schoolYear}
              values={filters.schoolYear}
              onChange={set("schoolYear")}
              placeholder="Select year"
              label="School Year"
              disabled={disabled}
              maxDisplayItems={1}
              singleSelect={true}
            />
          </div>
          <div className="col-span-2">
            <MultiDropdownSelector
              items={items.terms}
              values={filters.terms}
              onChange={set("terms")}
              placeholder="Select terms"
              label="Terms"
              disabled={disabled}
              maxDisplayItems={1}
              singleSelect={true}
              itemOrder={TERM_ORDER}
              classNameVar={filters.terms.length === 0 ? REQUIRED_OUTLINE : ""}
            />
          </div>
          <div className="col-span-4">
            <MultiDropdownSelector
              items={items.schools}
              values={filters.schools}
              onChange={set("schools")}
              placeholder="Select schools"
              label="Schools"
              disabled={disabled}
              maxDisplayItems={2}
              schoolValues={userSchools}
              classNameVar={filters.schools.length === 0 ? REQUIRED_OUTLINE : ""}
            />
          </div>
          <div className="col-span-4">
            <MultiDropdownSelector
              items={items.departments}
              values={filters.departments}
              onChange={set("departments")}
              placeholder={canPickCourses ? "Select departments" : pickScopeFirst}
              label="Departments"
              width="w-full"
              disabled={disabled || !canPickCourses}
              maxDisplayItems={3}
            />
          </div>
        </div>

        <Separator className="my-4" />
        <h1 className="mb-2 font-bold underline w-full text-center">Course and Teacher Filters</h1>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-4">
          <MultiDropdownSelector
            items={items.courses}
            values={filters.courses}
            onChange={set("courses")}
            placeholder={canPickCourses ? "Select Courses" : pickScopeFirst}
            label="Courses"
            width="w-full"
            disabled={disabled || !canPickCourses}
            maxDisplayItems={3}
            classNameVar={needsCourseOrTeacher ? REQUIRED_OUTLINE : ""}
          />
          <MultiDropdownSelector
            items={items.teachers}
            values={filters.teachers}
            onChange={set("teachers")}
            placeholder={canPickCourses ? "Select teachers" : pickScopeFirst}
            label="Teachers"
            width="w-full"
            disabled={disabled || !canPickCourses}
            maxDisplayItems={5}
          />
          <MultiDropdownSelector
            items={items.periods}
            values={filters.periods}
            onChange={set("periods")}
            placeholder="Select Periods"
            label="Period"
            width="w-full"
            disabled={disabled || items.periods.length === 0}
            maxDisplayItems={3}
          />
        </div>

        <Separator className="my-4" />
        <h1 className="mb-2 font-bold underline w-full text-center">Student Filters</h1>
        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
          <MultiDropdownSelector
            items={items.gender}
            values={filters.gender}
            onChange={set("gender")}
            placeholder="Select Gender"
            label="Gender"
            width="w-full"
            singleSelect={true}
            disabled={disabled || items.gender.length === 0}
            maxDisplayItems={1}
          />
          <MultiDropdownSelector
            items={items.ell}
            values={filters.ell}
            onChange={set("ell")}
            placeholder="Select ELL status"
            label="ELL Status"
            width="w-full"
            singleSelect={true}
            disabled={disabled || items.ell.length === 0}
            maxDisplayItems={1}
          />
          <MultiDropdownSelector
            items={items.specialEd}
            values={filters.specialEd}
            onChange={set("specialEd")}
            placeholder="Select Special Ed status"
            label="Special Ed Status"
            width="w-full"
            singleSelect={true}
            disabled={disabled || items.specialEd.length === 0}
            maxDisplayItems={1}
          />
          <MultiDropdownSelector
            items={items.ard}
            values={filters.ard}
            onChange={set("ard")}
            placeholder="Select Race / Ethnicity"
            label="Race / Ethnicity"
            width="w-full"
            singleSelect={true}
            disabled={disabled || items.ard.length === 0}
            maxDisplayItems={1}
          />
        </div>

        <Separator className="my-4" />
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <Button onClick={onReset} variant="outline" className="ml-auto" disabled={disabled}>
            Reset Filters
          </Button>
        </div>
      </CardContent>
    </Card>
  );
}
