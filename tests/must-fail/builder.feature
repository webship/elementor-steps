@must-fail
Feature: Assertions of the page builder that must fail
  Each scenario asserts something that is not true of the builder. Its last step must fail with the
  message of its description and a hint.

  Scenario: The builder edits another page
    Fails with: Expected the builder to edit "Widgets", but it edits "Builder Playground"
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then I should see the page builder editing "Widgets"

  Scenario: The page holds another number of widgets
    Fails with: Expected 3 "Heading" widget(s) on the page, but it has 1
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then the page should have 3 "Heading" widgets

  Scenario: A widget shows another text
    Fails with: Expected a "Heading" widget that shows "Not on the page"
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then the "Heading" widget should show "Not on the page"

  Scenario: A widget the pack does not know
    Fails with: "Carousel of dreams" is not a widget the pack knows
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then the page should have 1 "Carousel of dreams" widget

  Scenario: A control holds another value
    Fails with: Expected the "Title" control to be "Something else", but it is "Playground heading"
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    And I select the "Heading" widget with "Playground heading"
    Then the "Title" control should be "Something else"

  Scenario: A control the panel does not show
    Fails with: The panel shows no "Colour of dreams" control
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    And I select the "Heading" widget with "Playground heading"
    Then the "Colour of dreams" control should be "red"

  Scenario: Unsaved changes where there are none
    Fails with: Expected changes to save, but the builder holds none
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then the builder should have unsaved changes

  Scenario: A widget the free plugin only advertises
    Fails with: Expected the widgets panel to list "Countdown"
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    And I search the widgets panel for "Countdown"
    Then the widgets panel should list "Countdown"

  Scenario: Another view of the builder
    Fails with: Expected the builder to show the "Mobile" view, but it shows "Desktop"
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then the builder should show the "Mobile" view

  Scenario: Another status of the page
    Fails with: Expected the page to be "Draft" in the builder, but it is "Published"
    Given I am a logged in user with the "editor" user
    When I open the page "Builder Playground" in the builder
    Then the page should be "Draft" in the builder

  Scenario: A global colour the site does not have
    Fails with: Expected a global color "Brand". The site settings list
    Given I am a logged in user with the "admin" user
    When I open the page "Builder Playground" in the builder
    And I open the "Global Colors" site settings in the builder
    Then the global colors should include "Brand"

  Scenario: A global colour of another value
    Fails with: Expected the global color "Primary" to be #000000, but it is #6EC1E4
    Given I am a logged in user with the "admin" user
    When I open the page "Builder Playground" in the builder
    And I open the "Global Colors" site settings in the builder
    Then the global colors should include "Primary" with the value "#000000"
