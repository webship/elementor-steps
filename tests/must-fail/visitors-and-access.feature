@must-fail
Feature: Assertions of the page a visitor sees and of the access that must fail
  Each scenario asserts something that is not true of the site. Its last step must fail with the
  message of its description and a hint.

  Scenario: A page written without the builder
    Fails with: to be made with the page builder, but it holds none of its content
    Given I am an anonymous user
    And I go to "/sample-page/"
    Then the page should be made with the page builder

  Scenario: Another tab is open
    Fails with: Expected the "Pricing" tab to be open, but the open tab is "Overview"
    Given I am an anonymous user
    And I go to "/widgets/"
    Then the "Pricing" tab should be open

  Scenario: A tab the page does not have
    Fails with: The page has no "Reviews" tab. Its tabs: "Overview", "Features", "Pricing"
    Given I am an anonymous user
    And I go to "/widgets/"
    When I open the "Reviews" tab of the page

  Scenario: The open tab shows another text
    Fails with: Expected the open tab to show "Free for every site."
    Given I am an anonymous user
    And I go to "/widgets/"
    Then the open tab should show "Free for every site."

  Scenario: A closed accordion item
    Fails with: Expected the "Returns" accordion item to be open, but it is closed
    Given I am an anonymous user
    And I go to "/widgets/"
    Then the "Returns" accordion item should be open

  Scenario: The counter reaches another number
    Fails with: Expected the counter "Projects finished" to reach "300+", but it shows "250+"
    Given I am an anonymous user
    And I go to "/widgets/"
    Then the counter "Projects finished" should reach "300+"

  Scenario: The progress bar is at another percentage
    Fails with: Expected the progress bar "Design" to be at 50%, but it is at 75%
    Given I am an anonymous user
    And I go to "/widgets/"
    Then the progress bar "Design" should be at 50%

  Scenario: An alert that is there
    Fails with: Expected no alert "Planned maintenance", but the page shows it
    Given I am an anonymous user
    And I go to "/widgets/"
    Then I should not see the "Planned maintenance" alert box

  Scenario: A link to another address
    Fails with: Expected the icon list item "Read the guide" to link to /contact/
    Given I am an anonymous user
    And I go to "/widgets/"
    Then the icon list item "Read the guide" should link to "/contact/"

  Scenario: An item that is not a link
    Fails with: Expected the icon list item "Free updates" to be a link, but it is plain text
    Given I am an anonymous user
    And I go to "/widgets/"
    Then the icon list item "Free updates" should be a link

  Scenario: The builder for a page the editor may open
    Fails with: Expected the builder to be refused for the page "Widgets", but it opened
    Given I am a logged in user with the "editor" user
    Then the builder should be refused for the page "Widgets"

  Scenario: The role manager lets contributors in
    Fails with: Expected the role manager to let "Contributor" into the builder
    Given I am a logged in user with the "admin" user
    Then the role manager should not keep "Contributor" out of the builder

  Scenario: The builder offered for a page written without it
    Fails with: Expected the row of "Sample Page" to offer the builder, but it does not
    Given I am a logged in user with the "editor" user
    Then the pages list should offer the builder for "Sample Page"

  Scenario: A saved template the site does not have
    Fails with: Expected the saved templates to list "Pricing table"
    Given I am a logged in user with the "admin" user
    Then the saved templates should list "Pricing table"

  Scenario: A saved template of another type
    Fails with: Expected "Call to action" to be a "Page" template, but it is a "Section" one
    Given I am a logged in user with the "admin" user
    Then the saved templates should list "Call to action" as a "Page"
